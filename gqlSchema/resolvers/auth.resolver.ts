import {
  ChangePasswordArgs,
  ErrorCode,
  LogInGoogleUserArgs,
  LoginInput,
  MyContext,
  NoArgs,
} from "../../types";
import { requireAccountActor, requireAuth } from "../../utilities/authGuards";
import { resetCookies, setCookies } from "../../middleware/auth.middleware";
import {
  changePassword,
  logInAdmin,
  logInUser,
  logInWithGoogle,
  logOut,
  refreshAccessToken,
} from "../../services/auth.service";

const authResolver = {
  Mutation: {
    logInAdmin: async (_parent: unknown, args: LoginInput, context: MyContext) => {
      const result = await logInAdmin(args.input.email, args.input.password);
      setCookies(context.res, result.refreshToken);

      return {
        accessToken: result.accessToken,
        isLoggedIn: true,
        user: result.user,
      };
    },

    logInUser: async (_parent: unknown, args: LoginInput, context: MyContext) => {
      const result = await logInUser(args.input.email, args.input.password);
      setCookies(context.res, result.refreshToken);

      return {
        accessToken: result.accessToken,
        isLoggedIn: true,
        user: result.user,
      };
    },

    logInGoogleUser: async (_parent: unknown, args: LogInGoogleUserArgs, context: MyContext) => {
      const result = await logInWithGoogle(args.credential);
      setCookies(context.res, result.refreshToken);

      return {
        accessToken: result.accessToken,
        isLoggedIn: true,
        user: result.user,
      };
    },

    changePassWord: async (_parent: unknown, args: ChangePasswordArgs, context: MyContext) => {
      const auth = requireAccountActor(context);

      const { currentPassword, newPassword } = args.input;
      return changePassword(auth.id, currentPassword, newPassword);
    },

    logOutUser: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      await logOut(context.auth?.id);
      resetCookies(context.res);
      return {
        isLoggedIn: false,
      };
    },

    refreshToken: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      const refresh_token = context.req.cookies.refresh_token;

      try {
        const result = await refreshAccessToken(refresh_token);
        setCookies(context.res, result.refreshToken);

        return {
          accessToken: result.accessToken,
          isLoggedIn: true,
          user: result.user,
        };
      } catch (error) {
        if (
          (error as { extensions?: { code?: string } }).extensions?.code === ErrorCode.TOKEN_REVOKED
        ) {
          resetCookies(context.res);
        }
        throw error;
      }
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
