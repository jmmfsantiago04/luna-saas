import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SETTINGS_NOTES_MAX,
  commercialSettingsFieldsSchema,
  parseCommercialSettingsFields,
} from "./settings-validation";

describe("commercialSettingsFieldsSchema", () => {
  it("maps a missing or empty payload to nulls", () => {
    const empty = parseCommercialSettingsFields({});
    assert.equal(empty.success, true);
    if (empty.success) {
      assert.equal(empty.data.reservationPercent, null);
      assert.equal(empty.data.cashDiscountPercent, null);
      assert.equal(empty.data.storiesDeliveryDays, null);
      assert.equal(empty.data.galleryDeliveryDays, null);
      assert.equal(empty.data.alignmentDaysBefore, null);
      assert.equal(empty.data.notes, null);
    }

    const blanks = parseCommercialSettingsFields({
      reservationPercent: "  ",
      cashDiscountPercent: "",
      storiesDeliveryDays: "",
      galleryDeliveryDays: null,
      alignmentDaysBefore: undefined,
      notes: "   ",
    });
    assert.equal(blanks.success, true);
    if (blanks.success) {
      assert.equal(blanks.data.reservationPercent, null);
      assert.equal(blanks.data.cashDiscountPercent, null);
      assert.equal(blanks.data.storiesDeliveryDays, null);
      assert.equal(blanks.data.galleryDeliveryDays, null);
      assert.equal(blanks.data.alignmentDaysBefore, null);
      assert.equal(blanks.data.notes, null);
    }
  });

  it("accepts Luna Bahia commercial values from form strings", () => {
    const parsed = parseCommercialSettingsFields({
      reservationPercent: "30",
      cashDiscountPercent: "5",
      storiesDeliveryDays: "1",
      galleryDeliveryDays: "7",
      alignmentDaysBefore: "0",
      notes: "  Condições da Luna Bahia  ",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.reservationPercent, 30);
      assert.equal(parsed.data.cashDiscountPercent, 5);
      assert.equal(parsed.data.storiesDeliveryDays, 1);
      assert.equal(parsed.data.galleryDeliveryDays, 7);
      assert.equal(parsed.data.alignmentDaysBefore, 0);
      assert.equal(parsed.data.notes, "Condições da Luna Bahia");
    }
  });

  it("accepts percent bounds 0 and 100 and rejects out of range or non-integers", () => {
    assert.equal(parseCommercialSettingsFields({ reservationPercent: 0 }).success, true);
    assert.equal(parseCommercialSettingsFields({ cashDiscountPercent: 100 }).success, true);
    assert.equal(parseCommercialSettingsFields({ reservationPercent: -1 }).success, false);
    assert.equal(parseCommercialSettingsFields({ cashDiscountPercent: 101 }).success, false);
    assert.equal(parseCommercialSettingsFields({ reservationPercent: "10.5" }).success, false);
    assert.equal(parseCommercialSettingsFields({ reservationPercent: "abc" }).success, false);
  });

  it("accepts days of 0 or more and rejects negatives or non-integers", () => {
    assert.equal(parseCommercialSettingsFields({ storiesDeliveryDays: 0 }).success, true);
    assert.equal(parseCommercialSettingsFields({ galleryDeliveryDays: 7 }).success, true);
    assert.equal(parseCommercialSettingsFields({ alignmentDaysBefore: -1 }).success, false);
    assert.equal(parseCommercialSettingsFields({ storiesDeliveryDays: "1.5" }).success, false);
  });

  it("enforces the notes max length after trim", () => {
    assert.equal(
      parseCommercialSettingsFields({ notes: "a".repeat(SETTINGS_NOTES_MAX) }).success,
      true,
    );
    assert.equal(
      parseCommercialSettingsFields({ notes: "a".repeat(SETTINGS_NOTES_MAX + 1) }).success,
      false,
    );
  });

  it("rejects unexpected keys (strict), including organizationId", () => {
    assert.equal(
      parseCommercialSettingsFields({ reservationPercent: 30, organizationId: "should-not-pass" }).success,
      false,
    );
    assert.equal(
      commercialSettingsFieldsSchema.safeParse({ reservationPercent: 30, extra: true }).success,
      false,
    );
  });
});
