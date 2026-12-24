import verifyUser from "../utilities/verifyUser";
import { Response } from "express";

export const getAuth = (access_token: string | null) => {
  if (!access_token) return null;

  const JWT_SECRET = process.env.JWT_ACCESS_TOKEN_SECRET!; // because in serverless environment this variable is gurranted to run and be available at runtime but not sure in build time
  const auth = verifyUser(access_token.replace("Bearer ", ""), JWT_SECRET);
  return auth;
};

function refreshCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? ("none" as const) : ("lax" as const),
    path: "/graphql",
  };
}

export const setCookies = (res: Response, refreshToken: string) => {
  res.cookie("refresh_token", refreshToken, {
    ...refreshCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

export const resetCookies = (res: Response) => {
  res.clearCookie("refresh_token", refreshCookieOptions());
};
