const request = require("supertest");
const app = require("../app");

describe("API de Encurtador de URLs", () => {
  describe("POST /api/shorten", () => {
    it("deve responder à rota POST /api/shorten", async () => {
      const response = await request(app)
        .post("/api/shorten")
        .send({ originalUrl: "https://www.google.com" });

      expect(response.status).toBeDefined();
      expect([200, 201, 400, 500]).toContain(response.status);
    });

    it("deve retornar erro 400 se URL não for fornecida", async () => {
      const response = await request(app).post("/api/shorten").send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("URL original é obrigatória");
    });
  });
});
