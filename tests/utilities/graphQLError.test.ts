import { GraphQLError } from "graphql";
import gqlError from "../../utilities/graphQLError";
import { ErrorCode } from "../../types";

describe("gqlError", () => {
  it("builds a GraphQLError carrying the code", () => {
    const error = gqlError("User not found", ErrorCode.USER_NOT_FOUND);

    expect(error).toBeInstanceOf(GraphQLError);
    expect(error.message).toBe("User not found");
    expect(error.extensions.code).toBe(ErrorCode.USER_NOT_FOUND);
  });

  it("does not add an extra key when there are no field errors", () => {
    const error = gqlError("User not found", ErrorCode.USER_NOT_FOUND);

    expect(error.extensions).not.toHaveProperty("extra");
    expect(error.extensions).not.toHaveProperty("extras");
  });

  it("puts field errors under the extra key", () => {
    const error = gqlError("Login fields error", ErrorCode.VALIDATION_ERROR, {
      email: "Please insert email in correct format.",
    });

    expect(error.extensions.code).toBe(ErrorCode.VALIDATION_ERROR);
    expect(error.extensions.extra).toEqual({
      email: "Please insert email in correct format.",
    });
    expect(error.extensions).not.toHaveProperty("extras");
  });
});
