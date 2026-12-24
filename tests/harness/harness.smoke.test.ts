import http from "http";
import mongoose from "mongoose";
import { createServer } from "../../api/app";
import User from "../../dataLayer/schema/User";
import { TEST_ADMIN_PASSWORD_HASH } from "../helpers/adminCredentials";

describe("harness infrastructure", () => {
  describe("createServer builder (AC-4)", () => {
    it("returns an app, an http server, and an Apollo server without listening", async () => {
      const built = await createServer();

      expect(typeof built.app).toBe("function");
      expect(built.httpServer).toBeInstanceOf(http.Server);
      expect(built.httpServer.listening).toBe(false);
      expect(built.server).toBeDefined();
    });
  });

  describe("dummy environment (AC-5)", () => {
    it("sets dummy secrets so no real credentials are needed", () => {
      expect(process.env.JWT_ACCESS_TOKEN_SECRET).toBe("test-access-token-secret");
      expect(process.env.JWT_REFRESH_TOKEN_SECRET).toBe("test-refresh-token-secret");
      expect(process.env.ADMIN_EMAIL).toBe("admin@example.com");
      expect(process.env.ADMIN_PASSWORD_HASH).toBe(TEST_ADMIN_PASSWORD_HASH);
      expect(process.env.STRIPE_SECRET_KEY).toBe("sk_test_dummy");
    });
  });

  describe("in memory database (AC-1, AC-5)", () => {
    it("connects the worker to its own database", () => {
      const workerId = process.env.JEST_WORKER_ID ?? "1";

      expect(process.env.TEST_MONGO_URI).toMatch(/^mongodb:\/\//);
      expect(mongoose.connection.readyState).toBe(1);
      expect(mongoose.connection.name).toBe(`ecommerce_test_${workerId}`);
    });

    it("seeds a user for the isolation check", async () => {
      await User.create({
        firstName: "Isolation",
        lastName: "Check",
        email: "isolation.check@example.com",
        password: "Password123!",
        role: "customer",
      });

      expect(await User.countDocuments()).toBe(1);
    });

    it("starts the next test with an empty database", async () => {
      expect(await User.countDocuments()).toBe(0);
    });
  });
});
