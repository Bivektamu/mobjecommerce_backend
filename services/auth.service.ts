import "dotenv/config";
import bcrypt from "bcrypt";
import { OAuth2Client } from "google-auth-library";
import User from "../dataLayer/schema/User";
import { AuthTokens, CustomJwtPayload, ErrorCode, UserRole, ValidateSchema } from "../types";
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

// The frontend uses @react-oauth/google's useGoogleLogin (flow: "auth-code",
// redirect_uri: "postmessage") with a custom button for full control over the
// UI and loading state. That flow returns a one-time authorization code.
// We exchange the code for Google tokens here (needs GOOGLE_CLIENT_SECRET),
// then verify the returned ID token and build the user from its payload.
// "postmessage" is the redirect URI used by Google's popup code flow.
export async function logInWithGoogle(
  code: string,
): Promise<AuthTokens & { user: CustomJwtPayload }> {
  if (!code) throw gqlError("Google code not provided", ErrorCode.GOOGLE_ERROR);

  const googleClientId = process.env.GOOGLE_CLIENT_ID!;
  const client = new OAuth2Client({
    clientId: googleClientId,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    redirectUri: "postmessage",
  });

  let payload;
  try {
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      throw new Error("Google did not return an ID token");
    }
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: googleClientId,
    });
    payload = ticket.getPayload();
  } catch {
    throw gqlError("Google verification failed", ErrorCode.GOOGLE_ERROR);
  }

  if (!payload?.email || !payload.email_verified) {
    throw gqlError("Google verification failed", ErrorCode.GOOGLE_ERROR);
  }

  let user = await User.findOne({ email: payload.email });

  const jwtPayload: CustomJwtPayload = {
    role: UserRole.CUSTOMER,
    id: user?.id,
  };

  if (!user) {
    const [firstNameFromFull, ...restOfFull] = (payload.name ?? "").split(" ");

    user = new User({
      firstName: payload.given_name ?? firstNameFromFull ?? "",
      lastName: payload.family_name ?? restOfFull.join(" "),
      email: payload.email,
      role: UserRole.CUSTOMER,
      googleId: payload.sub,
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
