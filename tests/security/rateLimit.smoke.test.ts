import request from "supertest";
import { createServer } from "../../api/app";
import type { RateLimitConfig } from "../../middleware/rateLimit.middleware";

const PING_QUERY = "query { __typename }";
const LOG_IN_USER_MUTATION = `
  mutation LogInUser($input: LogInInput!) {
    logInUser(input: $input) {
      accessToken
    }
  }
`;

async function withServer(
  rateLimit: Partial<RateLimitConfig>,
  run: (app: Awaited<ReturnType<typeof createServer>>["app"]) => Promise<void>,
): Promise<void> {
  const built = await createServer({ rateLimit });
  try {
    await run(built.app);
  } finally {
    await built.server.stop();
  }
}

describe("rate limit smoke suite", () => {
  it("returns 429 with TOO_MANY_REQUESTS and rate limit headers when the general bucket is exceeded", async () => {
    await withServer({ generalMax: 2, authMax: 100, windowMs: 60_000 }, async (app) => {
      const first = await request(app).post("/graphql").send({ query: PING_QUERY });
      const second = await request(app).post("/graphql").send({ query: PING_QUERY });
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      const limited = await request(app).post("/graphql").send({ query: PING_QUERY });

      expect(limited.status).toBe(429);
      expect(limited.body).toEqual({
        errors: [
          {
            message: "Too many requests, please try again later.",
            extensions: { code: "TOO_MANY_REQUESTS" },
          },
        ],
      });
      expect(limited.headers["ratelimit-limit"]).toBe("2");
      expect(limited.headers["ratelimit-remaining"]).toBe("0");
      expect(limited.headers["ratelimit-reset"]).toBeDefined();
      expect(limited.headers["ratelimit-policy"]).toBe("2;w=60");
      expect(limited.headers["x-ratelimit-limit"]).toBeUndefined();
    });
  });

  it("trips the auth bucket while a regular query still passes", async () => {
    await withServer({ generalMax: 100, authMax: 2, windowMs: 60_000 }, async (app) => {
      const variables = { input: { email: "nobody@example.com", password: "Password123!" } };

      const first = await request(app)
        .post("/graphql")
        .send({ query: LOG_IN_USER_MUTATION, variables });
      const second = await request(app)
        .post("/graphql")
        .send({ query: LOG_IN_USER_MUTATION, variables });
      expect(first.status).toBe(200);
      expect(second.status).toBe(200);

      const limited = await request(app)
        .post("/graphql")
        .send({ query: LOG_IN_USER_MUTATION, variables });

      expect(limited.status).toBe(429);
      expect(limited.body.errors[0].extensions.code).toBe("TOO_MANY_REQUESTS");

      const regular = await request(app).post("/graphql").send({ query: PING_QUERY });

      expect(regular.status).toBe(200);
    });
  });

  it("never rate limits the Stripe webhook path", async () => {
    await withServer({ generalMax: 1, authMax: 1, windowMs: 60_000 }, async (app) => {
      for (let i = 0; i < 3; i += 1) {
        const response = await request(app)
          .post(`/webhooks/stripe/${process.env.NODE_ENV}`)
          .set("Content-Type", "application/json")
          .send("{}");

        expect(response.status).toBe(400);
        expect(response.text).toBe("Missing signature");
      }
    });
  });
});
