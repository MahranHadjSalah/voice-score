import { ArrowRight, Filter, Plus } from 'lucide-react';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { Card, CardBody, CardHeader } from '../components/Card';
import DataTable from '../components/DataTable';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { configForPath, tableColumns, tableRows, trendData } from './pageData';
import { PerformanceArea } from '../components/Charts';

export default function WorkspacePage({ path, mode = 'standard' }) {
  const config = configForPath(path);
  const Icon = config.icon;

  return (
    <section className="page">
      <PageHeader
        kicker={config.kicker}
        title={config.title}
        description={config.description}
        actions={<><Button variant="secondary" icon={Filter}>Filter</Button><Button variant="primary" icon={Plus}>Create</Button></>}
      />

      {mode === 'agent' ? <AgentWorkspace /> : mode === 'marketplace' ? <MarketplaceWorkspace /> : mode === 'tickets' ? <TicketsWorkspace /> : (
        <>
          <div className="stat-grid">
            <StatCard label="Total records" value="284" change="Updated today" icon={Icon} />
            <StatCard label="Quality" value="91%" change="+4.8% trend" icon={Icon} />
            <StatCard label="Queue" value="18" change="6 need review" icon={Icon} />
            <StatCard label="Coverage" value="96%" change="Healthy" icon={Icon} />
          </div>
          <div className="content-grid">
            <Card>
              <CardHeader title="Structured workflow" subtitle="A cleaner visual model for this workspace" />
              <CardBody>
                <div className="diagram">
                  {['Capture source data', 'Review quality signals', 'Assign next action', 'Track outcome'].map((item, index) => (
                    <div className="diagram-step" key={item}>
                      <span className="diagram-index">{index + 1}</span>
                      <strong>{item}</strong>
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Performance" subtitle="Recent quality movement" action={<Badge tone="purple">Score</Badge>} />
              <CardBody><PerformanceArea data={trendData} /></CardBody>
            </Card>
          </div>
          <Card>
            <CardHeader title="Records" subtitle="Consistent table styling for every module" />
            <CardBody><DataTable columns={tableColumns} rows={tableRows} /></CardBody>
          </Card>
        </>
      )}
    </section>
  );
}

function AgentWorkspace() {
  return (
    <div className="content-grid">
      <Card>
        <CardHeader title="Conversation preview" subtitle="Clean chat surfaces for support and knowledge workflows" action={<Badge tone="success">Ready</Badge>} />
        <CardBody>
          <div className="chat-panel">
            <div className="message message-agent">I can help summarize a call, retrieve knowledge base guidance, or prepare a coaching note.</div>
            <div className="message message-user">Show the strongest quality signals from this week.</div>
            <div className="message message-agent">Top signals are tone stability, reduced interruptions, and faster first-response handling.</div>
          </div>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Agent controls" subtitle="Reusable inputs and actions" />
        <CardBody>
          <div className="stack">
            <Button variant="primary" icon={ArrowRight}>Start session</Button>
            <Button variant="secondary">Load knowledge context</Button>
            <Button variant="secondary">Export transcript</Button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function MarketplaceWorkspace() {
  const items = [
    ['Nadia Karim', 'Retention specialist', '98%', 'Available'],
    ['Sami Trabelsi', 'Technical support', '94%', 'On call'],
    ['Lina Haddad', 'Billing support', '96%', 'Available'],
  ];

  return (
    <div className="market-grid">
      {items.map(([name, specialty, rating, status]) => (
        <Card className="operator-card" key={name}>
          <div className="operator-head">
            <span className="avatar">{name.split(' ').map((part) => part[0]).join('')}</span>
            <div>
              <h2 className="card-title">{name}</h2>
              <p className="card-subtitle">{specialty}</p>
            </div>
          </div>
          <div className="progress"><span className="progress-fill" style={{ width: rating }} /></div>
          <Badge tone={status === 'Available' ? 'success' : 'neutral'}>{status}</Badge>
          <Button variant="secondary">Open profile</Button>
        </Card>
      ))}
    </div>
  );
}

function TicketsWorkspace() {
  return (
    <div className="kanban">
      {['Open', 'In review', 'Resolved'].map((column, index) => (
        <div className="kanban-column" key={column}>
          <div className="kanban-title">{column}</div>
          {[1, 2, 3].map((item) => (
            <div className="task-card" key={item}>
              <strong>{column} ticket #{index + 1}{item}</strong>
              <span>Priority review, owner assigned, client response tracked</span>
              <Badge tone={index === 2 ? 'success' : 'neutral'}>{index === 2 ? 'Done' : 'Active'}</Badge>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
