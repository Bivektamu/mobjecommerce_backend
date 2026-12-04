import { GraphQLError } from "graphql";
import { ErrorCode, FormError } from "../types";

/**
 * Builds every API error the same way, so `extensions.code` is always present.
 */
const gqlError = (message: string, code: ErrorCode, extra?: FormError): GraphQLError =>
  new GraphQLError(message, {
    extensions: extra ? { code, extra } : { code },
  });

export default gqlError;
