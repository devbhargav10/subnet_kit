import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./subnet.js", import.meta.url), "utf8");
const { parseIp, calculateSubnet, prefixToMaskLong, longToIp, cidrCountFromHosts } =
  await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

test("parseIp accepts valid dotted-decimal IPv4 addresses", () => {
  assert.deepEqual(parseIp("0.0.0.0"), [0, 0, 0, 0]);
  assert.deepEqual(parseIp("255.255.255.255"), [255, 255, 255, 255]);
  assert.deepEqual(parseIp(" 192.168.1.10 "), [192, 168, 1, 10]);
});

test("parseIp rejects empty and malformed octets", () => {
  for (const address of [
    "192..1.1",
    "192.168.1.",
    ".192.168.1",
    "...",
    "192.168.+1.1",
    "192.168. 1.1",
    "192.168.1.1000",
    "192.168.1.256",
    "192.168.1.-1",
  ]) {
    assert.equal(parseIp(address), null, `${address} should be rejected`);
  }
  assert.equal(parseIp(null), null);
});

test("prefix conversion handles /0, /1, /24, /31, and /32", () => {
  assert.equal(longToIp(prefixToMaskLong(0)), "0.0.0.0");
  assert.equal(longToIp(prefixToMaskLong(1)), "128.0.0.0");
  assert.equal(longToIp(prefixToMaskLong(24)), "255.255.255.0");
  assert.equal(longToIp(prefixToMaskLong(31)), "255.255.255.254");
  assert.equal(longToIp(prefixToMaskLong(32)), "255.255.255.255");
});

test("calculateSubnet derives the expected /24 network details", () => {
  const result = calculateSubnet("192.168.1.130/24");

  assert.equal(result.error, undefined);
  assert.equal(result.prefix, 24);
  assert.deepEqual(result.networkOctets, [192, 168, 1, 0]);
  assert.deepEqual(result.broadcastOctets, [192, 168, 1, 255]);
  assert.deepEqual(result.firstHostOctets, [192, 168, 1, 1]);
  assert.deepEqual(result.lastHostOctets, [192, 168, 1, 254]);
  assert.equal(result.totalHosts, 256);
  assert.equal(result.usableHosts, 254);
});

test("calculateSubnet treats /31 and /32 as point-to-point and single-address ranges", () => {
  const p31 = calculateSubnet("192.0.2.10/31");
  assert.deepEqual(p31.networkOctets, [192, 0, 2, 10]);
  assert.deepEqual(p31.broadcastOctets, [192, 0, 2, 11]);
  assert.deepEqual(p31.firstHostOctets, [192, 0, 2, 10]);
  assert.deepEqual(p31.lastHostOctets, [192, 0, 2, 11]);
  assert.equal(p31.usableHosts, 2);

  const p32 = calculateSubnet("192.0.2.10/32");
  assert.deepEqual(p32.networkOctets, [192, 0, 2, 10]);
  assert.deepEqual(p32.broadcastOctets, [192, 0, 2, 10]);
  assert.deepEqual(p32.firstHostOctets, [192, 0, 2, 10]);
  assert.deepEqual(p32.lastHostOctets, [192, 0, 2, 10]);
  assert.equal(p32.usableHosts, 1);
});

test("calculateSubnet accepts prefix as a separate argument and rejects invalid prefixes", () => {
  assert.equal(calculateSubnet("10.1.2.3", 16).prefix, 16);
  for (const prefix of [-1, 33, 1.5, "24"]) {
    assert.ok(calculateSubnet("10.1.2.3", prefix).error);
  }
  assert.ok(calculateSubnet("not-an-ip/24").error);
});

test("cidrCountFromHosts rounds up to fit the requested host count", () => {
  assert.equal(cidrCountFromHosts(1), 30);
  assert.equal(cidrCountFromHosts(2), 30);
  assert.equal(cidrCountFromHosts(254), 24);
  assert.equal(cidrCountFromHosts(255), 23);
});
