import { GraphQLError } from "graphql";
import { sign } from "jsonwebtoken";
import { CustomJwtPayload, ErrorCode } from "../types";

export const createJwtTokens = (payload: CustomJwtPayload) => {
  const JWT_ACCESS_TOKEN_SECRET = process.env.JWT_ACCESS_TOKEN_SECRET;
  const JWT_REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_TOKEN_SECRET;

  if (!JWT_ACCESS_TOKEN_SECRET || !JWT_REFRESH_TOKEN_SECRET) {
    throw new GraphQLError("Jwt Secret not defined", {
      extensions: {
        code: ErrorCode.JWT_TOKEN_MISSING,
      },
    });
  }

  const accessToken = sign(payload, JWT_ACCESS_TOKEN_SECRET, {
    expiresIn: "15m",
  });

  const refreshToken = sign({ id: payload.id }, JWT_REFRESH_TOKEN_SECRET, {
    expiresIn: "7d",
  });

  return { accessToken, refreshToken };
};
