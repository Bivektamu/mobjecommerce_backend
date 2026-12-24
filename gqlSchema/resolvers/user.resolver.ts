import {
  AddressInput,
  CreateUserArgs,
  InputId,
  MyContext,
  NoArgs,
  UpdateAccountArgs,
} from "../../types";
import {
  requireAdmin,
  requireAuth,
  requireCustomer,
  resolveAccountUserId,
  resolveReadUserId,
} from "../../utilities/authGuards";
import {
  createUser,
  deleteAddress,
  deleteUser,
  getUserAddress,
  getUserAddresses,
  getUserById,
  getUserEmail,
  getUsers,
  updateAccount,
  updateAddress,
} from "../../services/user.service";

const userResolver = {
  Query: {
    users: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);
      return getUsers();
    },
    user: async (_parent: unknown, args: InputId, context: MyContext) => {
      const targetId = resolveReadUserId(context, args.id);
      return getUserById(targetId);
    },

    userAddresses: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      const auth = requireAuth(context);
      return getUserAddresses(auth.id);
    },
    userAddress: async (_parent: unknown, args: InputId, context: MyContext) => {
      const auth = requireAuth(context);
      return getUserAddress(auth.id, args.id);
    },
    userEmail: async (_parent: unknown, args: InputId, context: MyContext) => {
      const targetId = resolveReadUserId(context, args.id);
      return getUserEmail(targetId);
    },
  },

  Mutation: {
    createUser: async (_parent: unknown, args: CreateUserArgs) => {
      const { email, password, firstName, lastName } = args.input;

      return createUser({ email, password, firstName, lastName });
    },

    deleteUser: async (_parent: unknown, args: InputId, context: MyContext) => {
      const targetId = resolveAccountUserId(context, args.id);
      return deleteUser(targetId);
    },
    updateAddressById: async (_parent: unknown, args: AddressInput, context: MyContext) => {
      const auth = requireCustomer(context);
      return updateAddress(auth.id, args.input);
    },

    deleteAddress: async (_parent: unknown, args: InputId, context: MyContext) => {
      const auth = requireAuth(context);
      return deleteAddress(auth.id, args.id);
    },

    updateAccount: async (_parent: unknown, args: UpdateAccountArgs, context: MyContext) => {
      const auth = requireAdmin(context);
      return updateAccount(auth.id, args.input);
    },
  },
};

export default userResolver;
