import "dotenv/config";
import bcrypt from "bcrypt";
import { OAuth2Client } from "google-auth-library";
import User from "../dataLayer/schema/User";
import {
  AuthTokens,
  CustomJwtPayload,
  ErrorCode,
  GoogleUserInfo,
  UserRole,
  ValidateSchema,
} from "../types";
import gqlError from "../utilities/graphQLError";
import { createJwtTokens } from "../utilities/jwt";
import { validateOrThrow } from "../utilities/validateForm";
import verifyUser from "../utilities/verifyUser";

type UserDocument = InstanceType<typeof User>;

export async function logInAdmin(
  email: string,
  password: string,
): Promise<AuthTokens & { user: CustomJwtPayload }> {
  const passwordMatches = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH!);
  if (email !== process.env.ADMIN_EMAIL! || !passwordMatches) {
    throw gqlError("Invalid Credentials", ErrorCode.BAD_CREDENTIALS);
  }
  const admin = await User.findOne({ email });

  if (!admin) {
    throw gqlError("Admin not created", ErrorCode.USER_NOT_FOUND);
  }

  if (admin.role !== UserRole.ADMIN) {
    throw gqlError("User not authorized", ErrorCode.WRONG_USER_TYPE);
  }

  const payload: CustomJwtPayload = {
    role: UserRole.ADMIN,
    id: admin.id,
  };

  const { accessToken, refreshToken } = createJwtTokens(payload);

  admin.refreshToken = refreshToken;
  await admin.save();

  return { accessToken, refreshToken, user: payload };
}

export async function logInUser(
  email: string,
  password: string,
): Promise<AuthTokens & { user: UserDocument }> {
  const validateSchema: ValidateSchema[] = [
    { value: email, name: "email", type: "email" },
    { value: password, name: "password", type: "string" },
  ];
  validateOrThrow(validateSchema, "Login fields error");

  const user = await User.findOne({ email: email.toLowerCase() });

  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  if (user.role !== UserRole.CUSTOMER) {
    throw gqlError("Wrong User type", ErrorCode.WRONG_USER_TYPE);
  }

  const isMatched = await bcrypt.compare(password, user.password as string);

  if (!isMatched) {
    throw gqlError("Email or password wrong", ErrorCode.BAD_CREDENTIALS);
  }

  const payload: CustomJwtPayload = {
    role: UserRole.CUSTOMER,
    id: user.id,
  };

  const { accessToken, refreshToken } = createJwtTokens(payload);

  user.refreshToken = refreshToken;
  await user.save();

  return { accessToken, refreshToken, user };
}

export async function logInWithGoogle(
  credential: string,
): Promise<AuthTokens & { user: CustomJwtPayload }> {
  if (!credential) throw gqlError("Goggle Credential not provided", ErrorCode.GOOGLE_ERROR);

  const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

  const tokenInfo = await client.getTokenInfo(credential);

  if (tokenInfo.aud !== process.env.GOOGLE_CLIENT_ID) {
    throw gqlError("Goggle verification failed", ErrorCode.GOOGLE_ERROR);
  }
  const { email } = tokenInfo;
  let user = await User.findOne({ email });

  const jwtPayload: CustomJwtPayload = {
    role: UserRole.CUSTOMER,
    id: user?.id,
  };

  if (!user) {
    const response = await client.request<GoogleUserInfo>({
      url: "https://www.googleapis.com/oauth2/v3/userinfo",
      headers: {
        Authorization: `Bearer ${credential}`,
      },
    });

    const { family_name, given_name, sub } = response.data;

    user = new User({
      firstName: given_name,
      lastName: family_name,
      email,
      role: UserRole.CUSTOMER,
      googleId: sub,
    });

    await user.save();
    jwtPayload.id = user.id;
  }

  const { accessToken, refreshToken } = createJwtTokens(jwtPayload);

  user.refreshToken = refreshToken;
  await user.save();

  return { accessToken, refreshToken, user: jwtPayload };
}

export async function changePassword(
  id: string,
  currentPassword: string,
  newPassword: string,
): Promise<true> {
  const validateSchema: ValidateSchema[] = [
    {
      value: newPassword,
      name: "newPassword",
      msg: "Please insert new password in correct format.",
      type: "password",
    },
  ];
  validateOrThrow(validateSchema, "Validation error");

  const user = await User.findById(id);

  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  const isMatched = await bcrypt.compare(currentPassword, user.password as string);

  if (!isMatched) {
    throw gqlError("Bad Credentials", ErrorCode.BAD_CREDENTIALS);
  }

  const salt = bcrypt.genSaltSync(8);
  const hashedPassword = bcrypt.hashSync(newPassword, salt);

  await User.findByIdAndUpdate(id, {
    password: hashedPassword,
  });

  return true;
}

export async function logOut(userId?: string): Promise<void> {
  const user = await User.findById(userId);
  if (user) {
    user.refreshToken = "";
    await user.save();
  }
}

export async function refreshAccessToken(
  refreshToken?: string,
): Promise<AuthTokens & { user: CustomJwtPayload }> {
  if (!refreshToken) {
    throw gqlError("Refresh token missing", ErrorCode.JWT_TOKEN_MISSING);
  }

  const auth = verifyUser(refreshToken, process.env.JWT_REFRESH_TOKEN_SECRET!);
  const user = await User.findById(auth.id);
  if (!user || user.refreshToken !== refreshToken) {
    throw gqlError("Token Revoked", ErrorCode.TOKEN_REVOKED);
  }

  const payload: CustomJwtPayload = {
    role: user.role as UserRole,
    id: user.id,
  };
  const tokens = createJwtTokens(payload);

  user.refreshToken = tokens.refreshToken;
  await user.save();

  return { ...tokens, user: payload };
}
