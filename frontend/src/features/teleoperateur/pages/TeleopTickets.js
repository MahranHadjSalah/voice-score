import TicketsPage from '../../../shared/components/TicketsPage';
import {
  listMyTickets, startTicket, solveTicket, escalateTicket,
} from '../api/teleopApi';

export default function UserTickets() {
  return (
    <TicketsPage
      mode="engineer"
      listFn={p => listMyTickets(p)}
      startFn={id => startTicket(id)}
      solveFn={(id, body) => solveTicket(id, body)}
      escalateFn={(id, body) => escalateTicket(id, body)}
    />
  );
}
