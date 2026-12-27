import { assertEnv, REQUIRED_ENV_VARS } from "../../utilities/env";

function fullEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(REQUIRED_ENV_VARS.map((name) => [name, `value-for-${name}`]));
}

describe("assertEnv", () => {
  it("returns without throwing when every required variable is present", () => {
    expect(() => assertEnv(fullEnv())).not.toThrow();
  });

  it("names the single missing variable", () => {
    const env = fullEnv();
    delete env.STRIPE_WEBHOOK_SECRET;

    expect(() => assertEnv(env)).toThrow(
      "Missing required environment variables: STRIPE_WEBHOOK_SECRET",
    );
  });

  it("names every missing variable when several are absent", () => {
    const env = fullEnv();
    delete env.MONGO_URI;
    delete env.AWS_BUCKET;
    delete env.JWT_REFRESH_TOKEN_SECRET;

    expect(() => assertEnv(env)).toThrow(
      "Missing required environment variables: MONGO_URI, JWT_REFRESH_TOKEN_SECRET, AWS_BUCKET",
    );
  });

  it("treats an empty or whitespace only value as missing", () => {
    const env = fullEnv();
    env.ADMIN_EMAIL = "";
    env.AWS_REGION = "   ";

    expect(() => assertEnv(env)).toThrow(
      "Missing required environment variables: ADMIN_EMAIL, AWS_REGION",
    );
  });

  it("lists each required variable once", () => {
    expect(new Set(REQUIRED_ENV_VARS).size).toBe(REQUIRED_ENV_VARS.length);
  });

  it("includes every variable the server reads at runtime", () => {
    expect(REQUIRED_ENV_VARS).toEqual(
      expect.arrayContaining([
        "NODE_ENV",
        "MONGO_URI",
        "JWT_ACCESS_TOKEN_SECRET",
        "JWT_REFRESH_TOKEN_SECRET",
        "ADMIN_EMAIL",
        "ADMIN_PASSWORD_HASH",
        "LOCAL_URI",
        "PROD_URI",
        "STRIPE_SECRET_KEY",
        "STRIPE_WEBHOOK_SECRET",
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "AWS_REGION",
        "AWS_ACCESS_KEY_ID",
        "AWS_SECRET_ACCESS_KEY",
        "AWS_BUCKET",
      ]),
    );
    expect(REQUIRED_ENV_VARS).toContain("ADMIN_PASSWORD_HASH");
    expect(REQUIRED_ENV_VARS).not.toContain("ADMIN_PASSWORD");
    expect(REQUIRED_ENV_VARS).not.toContain("VERCEL");
    expect(REQUIRED_ENV_VARS).not.toContain("ADMIN_ID");
  });
});
