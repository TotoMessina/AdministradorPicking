export const money = (v: number) =>
  (Number(v) < 0 ? "-$" : "$") + Math.abs(Number(v)).toLocaleString("es-AR", { maximumFractionDigits: 2 });
