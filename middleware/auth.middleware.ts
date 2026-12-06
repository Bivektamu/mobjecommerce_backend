import verifyUser from "../utilities/verifyUser";
import { Response } from "express";

export const getAuth = (access_token: string | null) => {
  if (!access_token) return null;

  const JWT_SECRET = process.env.JWT_ACCESS_TOKEN_SECRET!; // because in serverless environment this variable is gurranted to run and be available at runtime but not sure in build time
  const auth = verifyUser(access_token.replace("Bearer ", ""), JWT_SECRET);
  return auth;
};

export const setCookies = (res: Response, refreshToken: string) => {
  res.cookie("refresh_token", refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/graphql",
  });
};

export const resetCookies = (res: Response) => {
  res.clearCookie("refresh_token", {
    path: "/graphql",
  });
};
