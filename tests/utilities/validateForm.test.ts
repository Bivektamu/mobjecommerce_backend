import { GraphQLError } from "graphql";
import validateForm, { validateOrThrow } from "../../utilities/validateForm";
import { ErrorCode, FormError, ValidateSchema } from "../../types";

describe("validateForm", () => {
  it("returns no errors for valid values", () => {
    const schema: ValidateSchema[] = [
      { value: "ada@example.com", name: "email", type: "email" },
      { value: "Password123!", name: "password", type: "password" },
    ];

    expect(validateForm(schema)).toEqual({});
  });

  it("reports a missing required value with the default message", () => {
    const errors = validateForm([{ value: "", name: "firstName", type: "string" }]);

    expect(errors).toEqual({ firstName: "Please insert firstName." });
  });

  it("uses the custom message when one is given", () => {
    const errors = validateForm([
      { value: "", name: "label", type: "string", msg: "Please insert a label." },
    ]);

    expect(errors).toEqual({ label: "Please insert a label." });
  });

  it("skips a missing value when required is false", () => {
    const errors = validateForm([
      { value: "home", name: "label", type: "string" },
      { value: "", name: "postcode", type: "string", required: false },
    ]);

    expect(errors).toEqual({});
  });

  it("reports an empty required array for checkbox and file fields", () => {
    const errors = validateForm([
      { value: [], name: "colors", type: "checkbox" },
      { value: [], name: "imgs", type: "file" },
    ]);

    expect(errors).toEqual({
      colors: "Please choose colors.",
      imgs: "Please upload imgs.",
    });
  });

  it("rejects a malformed email", () => {
    const errors: FormError = validateForm([
      { value: "not-an-email", name: "email", type: "email" },
    ]);

    expect(errors.email).toContain("Please insert email in correct format.");
  });

  it("rejects a password without the required character mix", () => {
    const errors: FormError = validateForm([{ value: "weak", name: "password", type: "password" }]);

    expect(errors.password).toContain("Minimum 8 characters");
  });

  it("rejects zero and negative numbers", () => {
    expect(validateForm([{ value: 0, name: "rating", type: "number" }])).toEqual({
      rating: "Please insert valid rating.",
    });
    expect(validateForm([{ value: -2, name: "rating", type: "number" }])).toEqual({
      rating: "Please insert valid rating.",
    });
  });

  it("accepts a positive number", () => {
    expect(validateForm([{ value: 5, name: "rating", type: "number" }])).toEqual({});
  });

  it("treats a numeric string as a number for the number rule", () => {
    expect(validateForm([{ value: "5", name: "rating", type: "number" }])).toEqual({});
    expect(validateForm([{ value: "0", name: "rating", type: "number" }])).toEqual({
      rating: "Please insert valid rating.",
    });
  });

  it("does not throw when a non string value reaches a string rule", () => {
    expect(() => validateForm([{ value: 123, name: "email", type: "email" }])).not.toThrow();
    expect(validateForm([{ value: 123, name: "email", type: "email" }])).toHaveProperty("email");
  });

  it("reports every invalid field, not just the first", () => {
    const errors = validateForm([
      { value: "", name: "firstName", type: "string" },
      { value: "", name: "lastName", type: "string" },
    ]);

    expect(Object.keys(errors)).toEqual(["firstName", "lastName"]);
  });
});

describe("validateOrThrow", () => {
  it("returns quietly when the form is valid", () => {
    expect(() =>
      validateOrThrow([{ value: "ada@example.com", name: "email", type: "email" }], "Bad form"),
    ).not.toThrow();
  });

  it("throws VALIDATION_ERROR with the field errors under extra", () => {
    let thrown: GraphQLError | undefined;
    try {
      validateOrThrow(
        [
          { value: "not-an-email", name: "email", type: "email" },
          { value: "", name: "password", type: "string" },
        ],
        "Login fields error",
      );
    } catch (error) {
      thrown = error as GraphQLError;
    }

    expect(thrown).toBeInstanceOf(GraphQLError);
    expect(thrown?.message).toBe("Login fields error");
    expect(thrown?.extensions.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(thrown?.extensions.extra).toHaveProperty("email");
    expect(thrown?.extensions.extra).toHaveProperty("password");
    expect(thrown?.extensions).not.toHaveProperty("extras");
  });
});
