import TicketsPage from '../../../shared/components/TicketsPage';
import {
  listTickets, editTicket, deleteTicket,
  assignTicket, listEngineers,
  listAssignableManagers, assignTicketManager,
} from '../api/managerApi';

export default function ManagerTickets() {
  return (
    <TicketsPage
      mode="staff"
      listFn={p => listTickets(p)}
      editFn={(id, body) => editTicket(id, body)}
      deleteFn={id => deleteTicket(id)}
      assignFn={(id, engId) => assignTicket(id, engId)}
      engineersFn={() => listEngineers()}
      managersFn={() => listAssignableManagers()}
      assignManagerFn={(id, managerId) => assignTicketManager(id, managerId)}
    />
  );
}
