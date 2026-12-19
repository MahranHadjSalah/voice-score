import { Download, Plus } from 'lucide-react';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { Card, CardBody, CardHeader } from '../components/Card';
import { PerformanceArea, VolumeBars } from '../components/Charts';
import DataTable from '../components/DataTable';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { configForPath, tableColumns, tableRows, trendData, volumeData } from './pageData';

export default function DashboardPage({ path }) {
  const config = configForPath(path);
  const Icon = config.icon;
  const stats = config.stats || [
    { label: 'Quality score', value: '91', change: '+5.1 this week', icon: Icon },
    { label: 'Reviews', value: '284', change: '48 awaiting action', icon: Icon },
    { label: 'Resolution rate', value: '96%', change: '+3% improvement', icon: Icon },
    { label: 'Open work', value: '12', change: '4 high priority', icon: Icon },
  ];

  return (
    <section className="page">
      <PageHeader
        kicker={config.kicker}
        title={config.title}
        description={config.description}
        actions={<><Button variant="secondary" icon={Download}>Export</Button><Button variant="accent" icon={Plus}>Add item</Button></>}
      />

      <div className="stat-grid">
        {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </div>

      <div className="content-grid">
        <Card>
          <CardHeader title="Quality trend" subtitle="Weekly score and interaction quality" action={<Badge tone="success">Live</Badge>} />
          <CardBody>
            <PerformanceArea data={trendData} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Work volume" subtitle="Current operational distribution" />
          <CardBody>
            <VolumeBars data={volumeData} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Recent activity" subtitle="Latest voice, chat, ticket, and coaching records" />
        <CardBody>
          <DataTable columns={tableColumns} rows={tableRows} />
        </CardBody>
      </Card>
    </section>
  );
}
