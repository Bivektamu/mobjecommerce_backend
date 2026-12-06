import type Stripe from "stripe";
import Order from "../dataLayer/schema/Order";
import { stripe } from "../lib/stripe";
import { CreateOrderData, ErrorCode } from "../types";
import getCountryCode from "../utilities/getCountryCode";
import gqlError from "../utilities/graphQLError";
import { createPendingOrder, priceCart } from "./order.service";

type OrderDocument = InstanceType<typeof Order>;

export async function createPaymentIntent(
  data: CreateOrderData,
): Promise<{ clientSecret: string | null; orderId: string }> {
  const priced = await priceCart(data);
  const order = await createPendingOrder(data, priced);

  const { street, city, state, postcode, building, country } = data.shippingAddress;

  const plainAddress = building
    ? building + ","
    : "" + `${street}, ${city}, ${state}, ${postcode}, ${country}`;
  const plainBilling = data.billingAddress.building
    ? data.billingAddress.building + ","
    : "" +
      `${data.billingAddress.street}, ${data.billingAddress.city}, ${data.billingAddress.state}, ${data.billingAddress.postcode}, ${data.billingAddress.country}`;

  let newPaymentIntent: Stripe.PaymentIntentCreateParams;

  if (data.userId) {
    const customer = order.customer as {
      firstName: string;
      lastName: string;
      email: string;
    };

    newPaymentIntent = {
      receipt_email: customer.email,
      amount: priced.total * 100,
      currency: "aud",
      shipping: {
        name: customer.firstName + " " + customer.lastName,
        address: {
          line1: street as string,
          city: city as string,
          state: state as string,
          postal_code: postcode as string,
          country: getCountryCode(country as string),
        },
      },
      metadata: {
        isGuest: "false",
        email: customer.email,
        orderId: order.id,
        customer: `${customer.firstName} ${customer.lastName}`,
        shippingAddress: plainAddress,
        billingAddress: plainBilling,
      },
      automatic_payment_methods: {
        enabled: true,
      },
    };
  } else {
    const guestEmail = data.email as string;

    newPaymentIntent = {
      receipt_email: guestEmail,
      amount: priced.total * 100,
      currency: "aud",
      shipping: {
        name: "guest",
        address: {
          line1: street as string,
          city: city as string,
          state: state as string,
          postal_code: postcode as string,
          country: getCountryCode(country as string),
        },
      },
      metadata: {
        isGuest: "true",
        email: guestEmail,
        orderId: order.id,
        customer: `guest`,
        shippingAddress: plainAddress,
        billingAddress: plainBilling,
      },
      automatic_payment_methods: {
        enabled: true,
      },
    };
  }

  const paymentIntent = await stripe.paymentIntents.create(newPaymentIntent);
  order.stripePaymentIntentId = paymentIntent.id;
  await order.save();

  return {
    clientSecret: paymentIntent.client_secret,
    orderId: order.id,
  };
}

export async function getOrderByPaymentIntent(paymentIntentId: string): Promise<OrderDocument> {
  const order = await Order.findOne({ stripePaymentIntentId: paymentIntentId });
  if (!order) {
    throw gqlError("Order not found", ErrorCode.NOT_FOUND);
  }
  return order;
}
