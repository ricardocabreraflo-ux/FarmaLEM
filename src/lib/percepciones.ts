import "server-only";

/**
 * Prima dominical (Art. 71 LFT): quien trabaja en domingo tiene derecho a un
 * pago extra de al menos 25% sobre su salario diario, por ese domingo
 * trabajado — sin importar si el domingo es su día normal de turno o no.
 *
 * Séptimo día (Art. 69 LFT): el día de descanso semanal debe pagarse con
 * salario íntegro. En FarmaLEM la tarifa diaria ya se fijó considerando ese
 * día (confirmado con el administrador), así que no se calcula aparte aquí
 * — este archivo solo deja esa aclaración visible en la pantalla.
 */
export const PRIMA_DOMINICAL_PCT = 25;

export interface PrimaDominicalResult {
  workedSunday: boolean;
  dailyRate: number;
  pct: number;
  amount: number;
}

export function primaDominicalForWeek(dailyRate: number, workedSunday: boolean, pct: number = PRIMA_DOMINICAL_PCT): PrimaDominicalResult {
  return { workedSunday, dailyRate, pct, amount: workedSunday ? dailyRate * (pct / 100) : 0 };
}
