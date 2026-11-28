import type { Field, Values } from "@/components/shared/FormDialog";
import { toOptions, vehicleStatusLabel } from "@/lib/labels";
import type { Settings, Vehicle } from "@/lib/types";

export const vehicleFields = (s: Settings): Field[] => {
  const countries = s.countries.map((c) => ({ value: c, label: c }));
  return [
    { key: "brand", label: "Marke", required: true }, { key: "model", label: "Modell", required: true },
    { key: "year", label: "Baujahr", type: "number" }, { key: "chassis", label: "Baureihe / Plattform" },
    { key: "vin", label: "FIN / VIN" }, { key: "mileage", label: "Kilometerstand (km)", type: "number" },
    { key: "originCountry", label: "Herkunftsland", type: "select", options: countries },
    { key: "targetCountry", label: "Zielmarkt", type: "select", options: countries },
    { key: "status", label: "Status", type: "select", options: toOptions(vehicleStatusLabel) },
    { key: "modelNote", label: "Modellhinweis" }, { key: "notes", label: "Notizen", type: "textarea" },
  ];
};

export const emptyVehicle = (s: Settings): Vehicle => ({
  id: "", brand: "", model: "", modelNote: "", chassis: "", year: null, vin: "", originCountry: "",
  targetCountry: s.defaultTargetCountry, status: "eingang", mileage: null, notes: "", createdAt: "", updatedAt: "", customerId: "",
});

export const toVehicle = (base: Vehicle, v: Values): Vehicle => ({ ...base, ...(v as Partial<Vehicle>) });
