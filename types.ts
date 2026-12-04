import { JwtPayload } from "jsonwebtoken";
import { Request, Response } from "express";
import type { FileUpload } from "graphql-upload-ts";

export type Address = {
  label: string;
  street: string;
  building?: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
  setAsDefault: boolean;
};

export interface AddressInput {
  input: Address & { id?: string };
}

export enum UserRole {
  ADMIN = "admin",
  CUSTOMER = "customer",
}

export type User = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: UserRole;
  googleId?: string;
};

export interface LoginInput {
  input: {
    email: string;
    password: string;
  };
}

export interface InputId {
  id?: string;
}

export interface CustomJwtPayload extends JwtPayload {
  role: UserRole;
  id: string;
}

export interface VerifiedUser {
  role: UserRole;
  id: string;
}

export interface MyContext {
  req: Request;
  res: Response;
  auth: VerifiedUser | null;
}

export interface InputProductImg {
  img: Promise<FileUpload>;
  _id: string;
}

export interface ProductImage {
  _id: string;
  url: string;
}

export interface FormError {
  [key: string]: string;
}

export interface ValidateSchema {
  name: string;
  type: string;
  value: unknown;
  msg?: string;
  required?: boolean;
}

export interface ReviewType {
  id: string;
  userId: string;
  productId: string;
  rating: number;
  review: string;
}

export interface CustomError extends Error {
  code: ErrorCode;
}

export enum ErrorCode {
  USER_NOT_FOUND = "USER_NOT_FOUND",
  ALREADY_EXISTS = "ALREADY_EXISTS",
  BAD_CREDENTIALS = "BAD_CREDENTIALS",
  SHIPPING_ADDRESS_ERROR = "SHIPPING_ADDRESS_ERROR",
  INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",
  NOT_AUTHENTICATED = "NOT_AUTHENTICATED",
  WRONG_USER_TYPE = "WRONG_USER_TYPE",
  VALIDATION_ERROR = "VALIDATION_ERROR",
  INPUT_ERROR = "INPUT_ERROR",
  NOT_FOUND = "NOT_FOUND",
  JWT_TOKEN_EXPIRED = "JWT_TOKEN_EXPIRED",
  JWT_TOKEN_INVALID = "JWT_TOKEN_INVALID",
  JWT_TOKEN_MISSING = "JWT_TOKEN_MISSING",
  GOOGLE_ERROR = "GOOGLE_ERROR",
  TOKEN_REVOKED = "TOKEN_REVOKED",
}

export enum OrderStatus {
  CREATED = "CREATED",
  PENDING = "PENDING",
  COMPLETED = "COMPLETED",
  PROCESSING = "PROCESSING",
  CANCELLED = "CANCELLED",
  FAILED = "FAILED",
  SHIPPED = "SHIPPED",
  REFUNDED = "REFUNDED",
}

export interface OrderItemPopulated {
  productId: ProductRef;
}

export interface ProductRef {
  _id: string;
  category: string;
}

export interface UnknownShape {
  [key: string]: number;
}

export interface CompletedOrder {
  _id: string;
  items: OrderItemPopulated[];
}

export interface OrderItemsCategoryCounter {
  category: string;
  count: number;
}

export interface OrderItem {
  productId: string;
  color: Color;
  quantity: number;
  size: Size;
  unitPrice: number;
}

export interface RefundSchema {
  refundId: string;
  amount: number;
  createdAt: Date;
}

export interface OrderItemInput {
  productId: string;
  color: Color;
  quantity: number;
  size: Size;
}

export interface CreateOrder {
  input: {
    items: OrderItemInput[];
    shippingAddress: Address;
    billingAddress: Omit<Address, "label" | "setAsDefault">;
    email?: string;
  };
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  email?: string;
  status: OrderStatus;
  currency: string;
  subTotal: number;
  tax: number;
  total: number;
  stripePaymentIntentId?: string;
  stripePaymentId?: string;
  items: OrderItem[];
  refunds?: RefundSchema[];
  customer?: Pick<User, "firstName" | "lastName" | "email">;
  shippingAddress: Address;
  billingAddress?: string;
  createdAt: Date;
  updatedAt: Date;
}

export enum Color {
  BLACK = "BLACK",
  RED = "RED",
  GRAY = "GRAY",
  WHITE = "WHITE",
  AMBER = "AMBER",
}

export enum Size {
  S = "S",
  M = "M",
  L = "L",
  XL = "XL",
}

export interface GoogleUserInfo {
  sub: string;
  name: string;
  given_name: string;
  family_name: string;
  picture: string;
  email: string;
  email_verified: boolean;
  locale: string;
}

/* GraphQL resolver argument shapes. They mirror the type definitions in gqlSchema/typeDefs. */

export type NoArgs = Record<string, never>;

export interface ProductImageUrl {
  id: string;
  url: string;
}

export interface UploadedProductImage {
  url: string;
}

export interface CreateProductInput {
  title: string;
  slug: string;
  description: string;
  colors: Color[];
  sizes: Size[];
  price: number;
  quantity: number;
  category: string;
  sku: string;
  stockStatus: boolean;
  featured: boolean;
  imgs: InputProductImg[];
}

export interface CreateProductArgs {
  input: CreateProductInput;
}

export interface EditProductInput {
  id: string;
  title: string;
  slug: string;
  description: string;
  colors: Color[];
  sizes: Size[];
  price: number;
  quantity: number;
  category: string;
  sku: string;
  stockStatus: boolean;
  featured: boolean;
  oldImgs: ProductImageUrl[];
  newImgs: InputProductImg[];
}

export interface EditProductArgs {
  input: EditProductInput;
}

export interface OrdersArgs {
  limit?: number;
}

export interface OrderByNumberArgs {
  orderNumber?: string;
}

export interface OrderStatusInput {
  id: string;
  status: OrderStatus;
}

export interface UpdateOrderStatusArgs {
  input: OrderStatusInput;
}

export interface UserOrdersArgs {
  id?: string;
}

export interface WishListProductInput {
  id: string;
}

export interface WishListInput {
  userId: string;
  products?: WishListProductInput[];
}

export interface WishListByUserIdArgs {
  userId?: string;
}

export interface AddToWishListArgs {
  input: WishListInput;
}

export interface CreateReviewInput {
  userId: string;
  productId: string;
  rating: number;
  review: string;
}

export interface CreateReviewArgs {
  input: CreateReviewInput;
}

export interface EditReviewInput {
  id: string;
  rating: number;
  review: string;
}

export interface EditReviewArgs {
  input: EditReviewInput;
}

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

export interface CreateUserArgs {
  input: CreateUserInput;
}

export interface UpdateAccountInput {
  firstName: string;
  lastName: string;
  email: string;
}

export interface UpdateAccountArgs {
  input: UpdateAccountInput;
}

export interface LogInGoogleUserArgs {
  credential: string;
}

export interface ChangePasswordInput {
  id: string;
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordArgs {
  input: ChangePasswordInput;
}

export interface OrderByPaymentIntentArgs {
  paymentIntentId: string;
}
