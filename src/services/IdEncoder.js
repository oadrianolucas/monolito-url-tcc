const Sqids = require("sqids");
const crypto = require("crypto");

class IdEncoder {
  constructor() {
    this.sqids = new Sqids({
      alphabet:
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ",
      minLength: 6,
    });

    this.encryptionKey =
      process.env.ENCRYPTION_KEY || "chave-secreta-32-caracteres-aqui";
    this.algorithm = "aes-256-gcm";
  }

  encrypt(text) {
    const iv = crypto.randomBytes(16);
    const key = crypto.scryptSync(this.encryptionKey, "salt", 32);
    const cipher = crypto.createCipheriv(this.algorithm, key, iv);

    let encrypted = cipher.update(text, "utf8", "hex");
    encrypted += cipher.final("hex");

    const authTag = cipher.getAuthTag();

    return iv.toString("hex") + ":" + authTag.toString("hex") + ":" + encrypted;
  }

  decrypt(encryptedText) {
    const parts = encryptedText.split(":");
    if (parts.length !== 3) {
      return null;
    }

    const iv = Buffer.from(parts[0], "hex");
    const authTag = Buffer.from(parts[1], "hex");
    const encrypted = parts[2];

    const key = crypto.scryptSync(this.encryptionKey, "salt", 32);
    const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  }

  encode(databaseId) {
    return this.sqids.encode([databaseId]);
  }

  decode(hash) {
    const numbers = this.sqids.decode(hash);
    if (!numbers || numbers.length === 0) {
      return null;
    }

    return numbers[0];
  }
}

module.exports = new IdEncoder();
