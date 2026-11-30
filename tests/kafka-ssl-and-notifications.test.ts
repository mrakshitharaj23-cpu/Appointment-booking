import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildKafkaSslOptions, resolvePemOrPath } from "../src/infrastructure/kafka/client";
import { escapeHtml } from "../src/modules/notifications/notifications.service";

describe("Kafka SSL / mTLS Configuration", () => {
  it("returns false when KAFKA_SSL is disabled", () => {
    assert.equal(buildKafkaSslOptions({ KAFKA_SSL: false }), false);
  });

  it("resolves inline PEM content with escaped newlines for CA, cert, and key", () => {
    const ssl = buildKafkaSslOptions({
      KAFKA_SSL: true,
      KAFKA_CA_CERT: "-----BEGIN CERTIFICATE-----\\nCA_DATA\\n-----END CERTIFICATE-----",
      KAFKA_ACCESS_CERT: "-----BEGIN CERTIFICATE-----\\nCERT_DATA\\n-----END CERTIFICATE-----",
      KAFKA_ACCESS_KEY: "-----BEGIN PRIVATE KEY-----\\nKEY_DATA\\n-----END PRIVATE KEY-----",
    });

    assert.equal(typeof ssl, "object");
    assert.ok(ssl && typeof ssl === "object");
    assert.equal(ssl.rejectUnauthorized, true);
    assert.deepEqual(ssl.ca, ["-----BEGIN CERTIFICATE-----\nCA_DATA\n-----END CERTIFICATE-----"]);
    assert.equal(ssl.cert, "-----BEGIN CERTIFICATE-----\nCERT_DATA\n-----END CERTIFICATE-----");
    assert.equal(ssl.key, "-----BEGIN PRIVATE KEY-----\nKEY_DATA\n-----END PRIVATE KEY-----");
  });

  it("returns undefined for empty PEM values", () => {
    assert.equal(resolvePemOrPath(""), undefined);
    assert.equal(resolvePemOrPath("   "), undefined);
    assert.equal(resolvePemOrPath(undefined), undefined);
  });
});

describe("Notification HTML Escaping", () => {
  it("escapes special HTML characters in email template fields", () => {
    assert.equal(
      escapeHtml(`<script>alert("xss")</script> & 'Prof'`),
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;Prof&#39;",
    );
  });
});
