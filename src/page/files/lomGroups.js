// Saved designs can predate rate keys. Keep their original descriptions as fallbacks.
const categories = [
  {
    title: "Core and windings",
    materials: {
      lamination: "Lamination",
      hvConductor: "HV Conductor",
      lvConductor: "LV Conductor",
      hvConnectionLeads: "HV Connection Leads",
      lvConnectionLeads: "LV Connection Leads",
      insulationMaterial: "Insulation Material",
      permaWood: "Perma Wood Items",
      coreBoltsAndTieRods: "Core bolts and tie rods",
    },
  },
  {
    title: "Tank and mechanical hardware",
    materials: {
      tankLidEtc: "Tank, Lid, etc.",
      liftingLugs: "Lifting Lugs",
      rollers: "CI Rollers Assembly",
      fasteners: "Fasteners",
      ratingPlate: "Rating Plate",
    },
  },
  {
    title: "Oil and oil-handling fittings",
    materials: {
      transformerOil: "Transformer Oil",
      breatherSilicaGel: "Breather Si Gel",
      drainValve: "Drain Valve",
      filterValve: "Filter Valve",
      samplingValve: "Sampling Valve",
      airReleasePlug: "Air Release Plug",
      thermoSiphon: "Thermo Siphon",
    },
  },
  {
    title: "Cooling system",
    materials: {
      radiatorsAndHeatExc: "Radiator/ Heat Exch",
      radiatorValves: "Radiator Valves",
      oilCirculatingPump: "Oil Circulating Pump",
      pumpControlCubicle: "Pump Control Cubicle",
    },
  },
  {
    title: "HV and LV terminals",
    materials: {
      hvCableBox: "Cable Box, HV",
      lvCableBox: "Cable Box, LV",
      hvBushing: "Bushing, HV",
      lvBushing: "Bushing, LV",
      biMetallicConnector: "Bi-metallic Connector",
    },
  },
  {
    title: "Tap changer and controls",
    materials: {
      oltc: "OLTC",
      octc: "OCTC",
      avrrtcc: "AVR and RTCC Panel",
    },
  },
  {
    title: "Protection and monitoring",
    materials: {
      oti: "OTI",
      wti: "WTI and WTICT",
      buchholzRelay: "Buchholz Relay",
      relayShutOffValve: "Relay Shut-off Valve",
      marshallingBox: "Marshalling Box",
      oilLevelGauge: "Oil Level gauge",
      mog: "MOG",
      pressureReliefValve: "Pressure Relief Valve",
      explosionVent: "Explosion Vent",
      thermometerPocket: "Thermometer Pocket",
    },
  },
  {
    title: "Other materials",
    materials: {
      otherMaterials: "Other Materials",
    },
  },
];

const byKey = new Map();
const byDescription = new Map();
categories.forEach(({ materials }, index) => {
  Object.entries(materials).forEach(([key, description]) => {
    byKey.set(key, index);
    byDescription.set(description.toLowerCase(), index);
  });
});

export function groupLom(rows) {
  const groups = categories.map(({ title }) => ({ title, items: [], subtotal: 0 }));
  rows.forEach((row, index) => {
    const description = row.description?.trim().toLowerCase();
    if (!row.isNew && description === "total material cost") return;

    const category = byKey.get(row.rateKey) ?? byDescription.get(description) ?? groups.length - 1;
    const selected = row.lomCategory && groups.find((group) => group.title === row.lomCategory);
    const group = selected || groups[category];
    // Edits and deletions still address the original Redux array.
    group.items.push({ row, index });
    group.subtotal += Math.round(Number(row.cost || 0) * 100);
  });

  const entries = [];
  let count = 0;
  let total = 0;
  for (const { title, items, subtotal } of groups) {
    if (!items.length) continue;
    entries.push({ type: "heading", title });
    for (const item of items) {
      entries.push({ type: "item", ...item, serial: ++count });
    }
    entries.push({ type: "subtotal", title, amount: subtotal / 100 });
    total += subtotal;
  }
  return { entries, count, totalCost: total / 100 };
}

export const formatCost = (value) => Number(value).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function lomPdfRows({ entries, totalCost }) {
  const bold = { fontStyle: "bold", halign: "left" };
  const body = entries.map(({ type, title, amount, row, serial }) => {
    if (type === "heading") {
      return [{ content: title, colSpan: 7, styles: { ...bold, fillColor: [224, 234, 244] } }];
    }
    if (type === "subtotal") {
      return [
        { content: title + " subtotal", colSpan: 6, styles: { ...bold, halign: "right" } },
        { content: formatCost(amount), styles: { ...bold, halign: "right" } },
      ];
    }
    return [serial, row.description, row.specification, row.unit, row.quantity, row.rate, formatCost(row.cost)];
  });
  body.push([{
    content: "Grand total (Rs.) " + formatCost(totalCost),
    colSpan: 7,
    styles: { ...bold, halign: "right", fillColor: [224, 234, 244] },
  }]);
  return body;
}
