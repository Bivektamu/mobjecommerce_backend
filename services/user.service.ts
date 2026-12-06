import bcrypt from "bcrypt";
import User from "../dataLayer/schema/User";
import {
  Address,
  CreateUserData,
  ErrorCode,
  UpdateAccountData,
  UpdateAddressData,
  UserRole,
  ValidateSchema,
} from "../types";
import gqlError from "../utilities/graphQLError";
import { validateOrThrow } from "../utilities/validateForm";

type UserDocument = InstanceType<typeof User>;
type AddressDocument = UserDocument["address"][number];

export async function getUsers(): Promise<UserDocument[]> {
  return User.find();
}

export async function getUserById(id?: string): Promise<UserDocument> {
  const user = await User.findById(id);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }
  return user;
}

export async function getUserAddresses(userId: string): Promise<AddressDocument[]> {
  const user = await User.findById(userId);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }
  return user.address;
}

export async function getUserAddress(userId: string, addressId?: string): Promise<AddressDocument> {
  const user = await User.findById(userId);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  const address = user.address.filter((item) => item.id === addressId);

  if (address.length < 1) {
    throw gqlError("Address not found", ErrorCode.NOT_FOUND);
  }
  return address[0];
}

export async function getUserEmail(id?: string): Promise<string> {
  const user = await User.findById(id);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }
  return user.email;
}

export async function createUser(data: CreateUserData): Promise<UserDocument> {
  const { email, password, firstName, lastName } = data;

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

  return user.save();
}

export async function deleteUser(id?: string): Promise<{ success: true }> {
  const deletedUser = await User.findByIdAndDelete(id);
  if (deletedUser) {
    return {
      success: true,
    };
  }

  throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
}

export async function updateAddress(userId: string, data: UpdateAddressData): Promise<true> {
  const user = await User.findById(userId);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  const { label, street, city, state, postcode, country, building, setAsDefault, id } = data;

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
}

export async function deleteAddress(userId: string, addressId?: string): Promise<true> {
  const user = await User.findById(userId);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  if (!addressId) {
    throw gqlError("Address Id not provided", ErrorCode.INPUT_ERROR);
  }

  await User.findByIdAndUpdate(user.id, { $pull: { address: { _id: addressId } } });
  return true;
}

export async function updateAccount(
  userId: string,
  data: UpdateAccountData,
): Promise<UserDocument | null> {
  const { firstName, lastName, email } = data;

  const validateSchema: ValidateSchema[] = [
    { value: firstName, name: "firstName", type: "string" },
    { value: lastName, name: "lastName", type: "string" },
    { value: email, name: "email", type: "email" },
  ];

  validateOrThrow(validateSchema, "Login fields error");

  const user = await User.findById(userId);
  if (!user) {
    throw gqlError("User not found", ErrorCode.USER_NOT_FOUND);
  }

  return User.findByIdAndUpdate(
    userId,
    {
      firstName,
      lastName,
      email,
    },
    { new: true },
  );
}
