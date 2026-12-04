import "dotenv/config";
import verifyUser from "../../utilities/verifyUser";
import {
  ChangePasswordArgs,
  CustomJwtPayload,
  ErrorCode,
  GoogleUserInfo,
  LogInGoogleUserArgs,
  LoginInput,
  MyContext,
  NoArgs,
  UserRole,
  ValidateSchema,
} from "../../types";
import { validateOrThrow } from "../../utilities/validateForm";
import User from "../../dataLayer/schema/User";
import bcrypt from "bcrypt";
import { OAuth2Client } from "google-auth-library";
import { createJwtTokens, resetCookies, setCookies } from "../../middleware/auth.middleware";
import { requireAuth } from "../../utilities/authGuards";
import gqlError from "../../utilities/graphQLError";
const authResolver = {
  Mutation: {
    logInAdmin: async (_parent: unknown, args: LoginInput, context: MyContext) => {
      const { email, password } = args.input;

      if (email !== process.env.ADMIN_EMAIL! || password !== process.env.ADMIN_PASSWORD!) {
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

      const { res } = context;
      setCookies(res, refreshToken);
      admin.refreshToken = refreshToken;
      await admin.save();

      return {
        accessToken,
        isLoggedIn: true,
        user: payload,
      };
    },

    logInUser: async (_parent: unknown, args: LoginInput, context: MyContext) => {
      const { email, password } = args.input;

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

      const isMatched = await bcrypt.compare(password as string, user.password as string);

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

      const { res } = context;

      setCookies(res, refreshToken);

      return {
        accessToken,
        isLoggedIn: true,
        user: user,
      };
    },
    logInGoogleUser: async (_parent: unknown, args: LogInGoogleUserArgs, context: MyContext) => {
      const { credential } = args;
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

      const { res } = context;
      setCookies(res, refreshToken);

      return {
        accessToken,
        isLoggedIn: true,
        user: jwtPayload,
      };
    },
    changePassWord: async (_parent: unknown, args: ChangePasswordArgs, context: MyContext) => {
      requireAuth(context);

      const { id, currentPassword, newPassword } = args.input;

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
    },
    logOutUser: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      const { res, auth } = context;
      const user = await User.findById(auth?.id);
      if (user) {
        user.refreshToken = "";
        await user.save();
      }
      resetCookies(res);
      return {
        isLoggedIn: false,
      };
    },

    refreshToken: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      const { req, res } = context;
      const refresh_token = req.cookies.refresh_token;
      if (!refresh_token) {
        throw gqlError("Refresh token missing", ErrorCode.JWT_TOKEN_MISSING);
      }
      const auth = verifyUser(refresh_token, process.env.JWT_REFRESH_TOKEN_SECRET!);
      const user = await User.findById(auth.id);
      if (!user || user.refreshToken !== refresh_token) {
        resetCookies(res);
        throw gqlError("Token Revoked", ErrorCode.TOKEN_REVOKED);
      }

      const payload: CustomJwtPayload = {
        role: user.role as UserRole,
        id: user.id,
      };
      const { accessToken, refreshToken } = createJwtTokens(payload);
      user.refreshToken = refreshToken;
      await user.save();
      setCookies(res, refreshToken);
      return {
        accessToken,
        isLoggedIn: true,
        user: payload,
      };
    },
  },
  Query: {
    getAuthStatus: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      const auth = requireAuth(context);
      return {
        isLoggedIn: true,
        user: auth,
      };
    },
  },
};

export default authResolver;
