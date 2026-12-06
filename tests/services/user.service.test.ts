import { seedUser } from "../helpers/seed";
import { getUserAddresses, getUserById, updateAddress } from "../../services/user.service";
import { Address } from "../../types";

function makeAddress(overrides: Partial<Address> = {}): Address {
  return {
    label: "Home",
    street: "1 Main Street",
    city: "Sydney",
    state: "NSW",
    postcode: "2000",
    country: "Australia",
    setAsDefault: false,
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

describe("user service", () => {
  it("moves the default flag when a second address is marked default", async () => {
    const user = await seedUser({ email: "address.swap@example.com" });

    await updateAddress(user.id, makeAddress({ street: "1 First Street", setAsDefault: true }));
    await updateAddress(user.id, makeAddress({ street: "2 Second Street", setAsDefault: true }));

    const addresses = await getUserAddresses(user.id);

    expect(addresses).toHaveLength(2);
    expect(addresses[0].street).toBe("1 First Street");

    const defaults = addresses.filter((address) => address.setAsDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].street).toBe("2 Second Street");
  });

  it("leaves the existing default in place when a new address is not default", async () => {
    const user = await seedUser({ email: "address.single@example.com" });

    await updateAddress(user.id, makeAddress({ street: "1 First Street", setAsDefault: true }));
    await updateAddress(user.id, makeAddress({ street: "2 Second Street", setAsDefault: false }));

    const addresses = await getUserAddresses(user.id);

    expect(addresses).toHaveLength(2);

    const defaults = addresses.filter((address) => address.setAsDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].street).toBe("1 First Street");
  });

  it("throws USER_NOT_FOUND for an unknown user", async () => {
    await expectErrorCode(getUserById("000000000000000000000000"), "USER_NOT_FOUND");
  });
});
