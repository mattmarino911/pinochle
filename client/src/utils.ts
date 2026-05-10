import type { Seat } from './types';

export function partnerSeat(seat: Seat): Seat {
  return ((seat + 2) % 4) as Seat;
}

export function leftOf(seat: Seat): Seat {
  return ((seat + 1) % 4) as Seat;
}

export function seatTeam(seat: Seat): 0 | 1 {
  return (seat % 2) as 0 | 1;
}
