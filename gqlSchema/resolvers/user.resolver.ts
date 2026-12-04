import User from "../../dataLayer/schema/User";
import {
  Address,
  AddressInput,
  CreateUserArgs,
  ErrorCode,
  InputId,
  MyContext,
  NoArgs,
  UpdateAccountArgs,
  UserRole,
  ValidateSchema,
} from "../../types";
import { validateOrThrow } from "../../utilities/validateForm";
import bcrypt from "bcrypt";
import { requireAdmin, requireAuth, requireCustomer } from "../../utilities/authGuards";
import gqlError from "../../utilities/graphQLError";

const userRresolver = {
  Query: {
    users: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      requireAdmin(context);

      const users = await User.find();
      return users;
    },
    user: async (_parent: unknown, args: InputId, context: MyContext) => {
      requireAuth(context);

      const id = args.id;

      const findUser = await User.findById(id);
      if (!findUser) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }
      return findUser;
    },

    userAddresses: async (_parent: unknown, _args: NoArgs, context: MyContext) => {
      const auth = requireAuth(context);

      const user = await User.findById(auth.id);
      if (!user) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }
      return user.address;
    },
    userAddress: async (_parent: unknown, args: InputId, context: MyContext) => {
      const auth = requireAuth(context);

      const user = await User.findById(auth.id);
      if (!user) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }

      const address = user.address.filter((item) => item.id === args.id);

      if (address.length < 1) {
        throw gqlError("Address not found", ErrorCode.NOT_FOUND);
      }
      return address[0];
    },
    userEmail: async (_parent: unknown, args: InputId) => {
      const id = args.id;
      const user = await User.findById(id);
      if (!user) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }
      return user.email;
    },
  },

  Mutation: {
    createUser: async (_parent: unknown, args: CreateUserArgs) => {
      const { email, password, firstName, lastName } = args.input;

      const validateSchema: ValidateSchema[] = [
        { value: firstName, name: "firstName", type: "string" },
        { value: lastName, name: "lastName", type: "string" },
        { value: email, name: "email", type: "email" },
        { value: password, name: "password", type: "password" },
      ];
      validateOrThrow(validateSchema, "Login fields error");

      const userExists = await User.findOne({ email: email.toLowerCase() });
      if (userExists) {
        throw gqlError("User already exists", ErrorCode.ALREADY_EXISTS);
      }

      const user = new User({
        firstName,
        lastName,
        email: email.toLowerCase(),
        password,
        role: UserRole.CUSTOMER,
      });

      const salt = bcrypt.genSaltSync(8);

      user.password = bcrypt.hashSync(password, salt);

      return await user.save();
    },

    deleteUser: async (_parent: unknown, args: InputId, context: MyContext) => {
      requireAuth(context);

      const { id } = args;

      const deletedUser = await User.findByIdAndDelete(id);
      if (deletedUser) {
        return {
          success: true,
        };
      }
      throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
    },
    updateAddressById: async (_parent: unknown, args: AddressInput, context: MyContext) => {
      const auth = requireCustomer(context);

      const user = await User.findById(auth.id);
      if (!user) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }

      const { label, street, city, state, postcode, country, building, setAsDefault, id } =
        args.input;

      const validateSchema: ValidateSchema[] = [
        { value: label, name: "label", type: "string" },
        { value: street, name: "street", type: "string" },
        { value: city, name: "city", type: "string" },
        { value: state, name: "state", type: "string" },
        { value: postcode, name: "postcode", type: "string", required: false },
        { value: country, name: "country", type: "string" },
      ];

      validateOrThrow(validateSchema, "Form Validation error");

      const address: Address = {
        label,
        street,
        city,
        state,
        country,
        postcode,
        setAsDefault,
      };

      if (building) address.building = building;

      // this code is to remove any default address incase incoming address is set as default
      if (setAsDefault && user.address.length > 0) {
        user.set(
          "address",
          user.address.map((item) => ({
            ...item,
            setAsDefault: false,
          })),
        );
        await user.save();
      }

      if (id) {
        await User.findOneAndUpdate(
          { _id: user.id, "address._id": id }, // Find user by id and specific address by id
          {
            $set: {
              "address.$": { ...address, _id: id }, // $ is the positional operator. It acts as placeholder for first element in the address array that matches the condition, which is completely replaced by new address details
            },
          },
        );
      } else {
        await User.findByIdAndUpdate(user.id, { $push: { address: address } });
      }

      return true;
    },

    deleteAddress: async (_parent: unknown, args: InputId, context: MyContext) => {
      const auth = requireAuth(context);

      const user = await User.findById(auth.id);
      if (!user) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }

      if (!args.id) {
        throw gqlError("Address Id not provided", ErrorCode.INPUT_ERROR);
      }

      await User.findByIdAndUpdate(user.id, { $pull: { address: { _id: args.id } } });
      return true;
    },

    updateAccount: async (_parent: unknown, args: UpdateAccountArgs, context: MyContext) => {
      const auth = requireAdmin(context);

      const { firstName, lastName, email } = args.input;

      const validateSchema: ValidateSchema[] = [
        { value: firstName, name: "firstName", type: "string" },
        { value: lastName, name: "lastName", type: "string" },
        { value: email, name: "email", type: "email" },
      ];

      validateOrThrow(validateSchema, "Login fields error");

      const finduser = await User.findById(auth.id);
      if (!finduser) {
        throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
      }

      const updatedUser = await User.findByIdAndUpdate(
        auth.id,
        {
          firstName,
          lastName,
          email,
        },
        { new: true },
      );

      return updatedUser;
    },
  },
};

export default userRresolver;
