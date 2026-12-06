import type Stripe from "stripe";
import { seedProduct, seedUser } from "../helpers/seed";
import { createPaymentIntent, getOrderByPaymentIntent } from "../../services/payment.service";
import { stripe } from "../../lib/stripe";
import { Address, Color, CreateOrderData, ErrorCode, OrderStatus, Size } from "../../types";

jest.mock("../../lib/stripe", () => ({
  stripe: {
    paymentIntents: {
      create: jest.fn(),
    },
  },
}));

const createIntentMock = stripe.paymentIntents.create as unknown as jest.Mock;

const shippingAddress: Address = {
  label: "Home",
  street: "1 Main Street",
  city: "Sydney",
  state: "NSW",
  postcode: "2000",
  country: "Australia",
  setAsDefault: true,
};

const billingAddress = {
  street: "2 Billing Way",
  city: "Melbourne",
  state: "VIC",
  postcode: "3000",
  country: "Australia",
};

function makeOrderData(overrides: Partial<CreateOrderData> = {}): CreateOrderData {
  return {
    items: [],
    shippingAddress,
    billingAddress,
    ...overrides,
  };
}

function getErrorCode(error: unknown): string | undefined {
  return (error as { extensions?: { code?: string } }).extensions?.code;
}

async function expectErrorCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(getErrorCode(error)).toBe(code);
    return;
  }

  throw new Error(`Expected ${code}, but the call resolved.`);
}

describe("payment service", () => {
  beforeEach(() => {
    createIntentMock.mockReset();
  });

  it("creates an intent for a signed in customer with the priced totals and metadata", async () => {
    const user = await seedUser({
      email: "pay.customer@example.com",
      firstName: "Pay",
      lastName: "Customer",
    });
    const product = await seedProduct({ price: 25, slug: "payment-product" });
    createIntentMock.mockResolvedValue({ id: "pi_service_test", client_secret: "cs_service_test" });

    const result = await createPaymentIntent(
      makeOrderData({
        userId: user.id,
        items: [{ productId: product.id, color: Color.BLACK, quantity: 2, size: Size.M }],
      }),
    );

    expect(result.clientSecret).toBe("cs_service_test");
    expect(createIntentMock).toHaveBeenCalledTimes(1);
    const params = createIntentMock.mock.calls[0][0] as Stripe.PaymentIntentCreateParams;
    expect(params.amount).toBe(5500);
    expect(params.currency).toBe("aud");
    expect(params.receipt_email).toBe("pay.customer@example.com");
    expect(params.shipping?.name).toBe("Pay Customer");
    expect(params.shipping?.address).toMatchObject({
      line1: "1 Main Street",
      city: "Sydney",
      state: "NSW",
      postal_code: "2000",
      country: "AUS",
    });
    expect(params.metadata).toMatchObject({
      isGuest: "false",
      email: "pay.customer@example.com",
      orderId: result.orderId,
      customer: "Pay Customer",
      shippingAddress: "1 Main Street, Sydney, NSW, 2000, Australia",
      billingAddress: "2 Billing Way, Melbourne, VIC, 3000, Australia",
    });
    expect(params.automatic_payment_methods).toEqual({ enabled: true });

    const order = await getOrderByPaymentIntent("pi_service_test");
    expect(order.id).toBe(result.orderId);
    expect(order.status).toBe(OrderStatus.PENDING);
    expect(order.subTotal).toBe(50);
    expect(order.tax).toBe(5);
    expect(order.total).toBe(55);
    expect(order.stripePaymentIntentId).toBe("pi_service_test");
  });

  it("creates an intent for a guest with the guest metadata", async () => {
    const product = await seedProduct({ price: 10, slug: "guest-payment-product" });
    createIntentMock.mockResolvedValue({ id: "pi_guest_test", client_secret: "cs_guest_test" });

    const result = await createPaymentIntent(
      makeOrderData({
        email: "guest.payment@example.com",
        items: [{ productId: product.id, color: Color.WHITE, quantity: 3, size: Size.S }],
      }),
    );

    const params = createIntentMock.mock.calls[0][0] as Stripe.PaymentIntentCreateParams;
    expect(params.amount).toBe(3300);
    expect(params.currency).toBe("aud");
    expect(params.receipt_email).toBe("guest.payment@example.com");
    expect(params.shipping?.name).toBe("guest");
    expect(params.metadata).toMatchObject({
      isGuest: "true",
      email: "guest.payment@example.com",
      orderId: result.orderId,
      customer: "guest",
    });

    const order = await getOrderByPaymentIntent("pi_guest_test");
    expect(order.email).toBe("guest.payment@example.com");
    expect(order.userId).toBeUndefined();
    expect(order.total).toBe(33);
    expect(result.clientSecret).toBe("cs_guest_test");
  });

  it("keeps the legacy address string that holds only the building when one is given", async () => {
    const product = await seedProduct({ price: 40, slug: "building-payment-product" });
    createIntentMock.mockResolvedValue({ id: "pi_building_test", client_secret: "cs_building" });

    await createPaymentIntent(
      makeOrderData({
        email: "building.payment@example.com",
        shippingAddress: { ...shippingAddress, building: "Suite 5" },
        items: [{ productId: product.id, color: Color.BLACK, quantity: 1, size: Size.M }],
      }),
    );

    const params = createIntentMock.mock.calls[0][0] as Stripe.PaymentIntentCreateParams;
    expect(params.metadata?.shippingAddress).toBe("Suite 5,");
    expect(params.metadata?.billingAddress).toBe("2 Billing Way, Melbourne, VIC, 3000, Australia");
  });

  it("does not call Stripe when the cart is empty", async () => {
    await expectErrorCode(createPaymentIntent(makeOrderData()), ErrorCode.INPUT_ERROR);

    expect(createIntentMock).not.toHaveBeenCalled();
  });

  it("throws NOT_FOUND for an unknown payment intent id", async () => {
    await expectErrorCode(getOrderByPaymentIntent("pi_unknown"), ErrorCode.NOT_FOUND);
  });
});
