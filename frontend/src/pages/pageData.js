import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  BriefcaseBusiness,
  Clock3,
  Headphones,
  MessageSquare,
  Mic2,
  Monitor,
  ShieldCheck,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';

export const trendData = [
  { name: 'Mon', score: 74, quality: 69 },
  { name: 'Tue', score: 81, quality: 76 },
  { name: 'Wed', score: 79, quality: 82 },
  { name: 'Thu', score: 86, quality: 80 },
  { name: 'Fri', score: 91, quality: 88 },
  { name: 'Sat', score: 84, quality: 83 },
  { name: 'Sun', score: 89, quality: 90 },
];

export const volumeData = [
  { name: 'Calls', value: 142 },
  { name: 'Chats', value: 96 },
  { name: 'Tickets', value: 38 },
  { name: 'Reviews', value: 74 },
];

export const operators = [
  { id: 'op-1', name: 'Nadia Karim', specialty: 'Customer retention', rating: '98%', status: 'Available' },
  { id: 'op-2', name: 'Sami Trabelsi', specialty: 'Technical support', rating: '94%', status: 'On call' },
  { id: 'op-3', name: 'Lina Haddad', specialty: 'Billing support', rating: '96%', status: 'Available' },
];

export const tableRows = [
  { id: 'a1', owner: 'Nadia Karim', type: 'Voice analysis', score: '92', status: 'Reviewed', date: 'Today' },
  { id: 'a2', owner: 'Sami Trabelsi', type: 'Client chat', score: '88', status: 'Queued', date: 'Yesterday' },
  { id: 'a3', owner: 'Lina Haddad', type: 'Coaching', score: '95', status: 'Complete', date: 'May 03' },
  { id: 'a4', owner: 'Youssef Ben Ali', type: 'Ticket', score: '81', status: 'Open', date: 'May 02' },
];

export const tableColumns = [
  { key: 'owner', label: 'Owner' },
  { key: 'type', label: 'Type' },
  { key: 'score', label: 'Score' },
  { key: 'status', label: 'Status' },
  { key: 'date', label: 'Date' },
];

export const pageConfigs = {
  '/admin/dashboard': {
    role: 'Admin',
    kicker: 'Operations',
    title: 'Executive overview',
    description: 'Monitor platform activity, operator quality, AI support health, and review queues from one balanced workspace.',
    icon: ShieldCheck,
    stats: [
      { label: 'Active operators', value: '42', change: '+8% this week', icon: Users },
      { label: 'Avg. score', value: '89', change: '+4.2 quality points', icon: TrendingUp },
      { label: 'AI sessions', value: '1.2k', change: '124 reviewed', icon: Bot },
      { label: 'Open tickets', value: '18', change: '6 high priority', icon: Ticket },
    ],
  },
  '/manager/dashboard': {
    role: 'Manager',
    kicker: 'Team performance',
    title: 'Manager workspace',
    description: 'Track coaching progress, feedback quality, knowledge coverage, and team service patterns.',
    icon: BarChart3,
  },
  '/teleoperateur/dashboard': {
    role: 'Teleoperator',
    kicker: 'Personal workspace',
    title: 'Daily performance',
    description: 'See your voice quality, coaching milestones, messages, and recent analysis outcomes in one place.',
    icon: Headphones,
  },
  '/user/dashboard': {
    role: 'Client',
    kicker: 'Client portal',
    title: 'Service dashboard',
    description: 'Access direct messages, marketplace operators, AI support, and your recent client interactions.',
    icon: BriefcaseBusiness,
  },
};

export const navGroups = [
  {
    label: 'Admin',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard', icon: Activity },
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/rag', label: 'Knowledge', icon: BookOpen },
      { to: '/admin/teleoperators', label: 'Teleoperators', icon: Headphones },
      { to: '/admin/desktop', label: 'Desktop usage', icon: Monitor },
      { to: '/admin/tickets', label: 'Tickets', icon: Ticket },
      { to: '/admin/settings', label: 'Settings', icon: ShieldCheck },
    ],
  },
  {
    label: 'Manager',
    items: [
      { to: '/manager/dashboard', label: 'Dashboard', icon: BarChart3 },
      { to: '/manager/knowledge', label: 'Knowledge', icon: BookOpen },
      { to: '/manager/agent', label: 'Agent', icon: Bot },
      { to: '/manager/feedback', label: 'Feedback', icon: MessageSquare },
      { to: '/manager/availability', label: 'Availability', icon: Clock3 },
      { to: '/manager/teleoperators', label: 'Teleoperators', icon: Headphones },
      { to: '/manager/tickets', label: 'Tickets', icon: Ticket },
    ],
  },
  {
    label: 'Workspaces',
    items: [
      { to: '/teleoperateur/dashboard', label: 'Teleop home', icon: Headphones },
      { to: '/teleoperateur/analyze', label: 'Analyze', icon: Mic2 },
      { to: '/teleoperateur/coaching', label: 'Coaching', icon: TrendingUp },
      { to: '/teleoperateur/history', label: 'History', icon: Clock3 },
      { to: '/teleoperateur/agent', label: 'Agent', icon: Bot },
      { to: '/teleoperateur/messages', label: 'Messages', icon: MessageSquare },
      { to: '/marketplace', label: 'Marketplace', icon: BriefcaseBusiness },
      { to: '/marketplace/agent', label: 'Public agent', icon: Bot },
    ],
  },
];

export function configForPath(pathname) {
  if (pageConfigs[pathname]) {
    return pageConfigs[pathname];
  }

  const label = pathname
    .split('/')
    .filter(Boolean)
    .slice(-1)[0]
    ?.replace(/-/g, ' ')
    ?.replace(/\b\w/g, (char) => char.toUpperCase()) || 'Workspace';

  const role = pathname.includes('/admin')
    ? 'Admin'
    : pathname.includes('/manager')
      ? 'Manager'
      : pathname.includes('/teleoperateur')
        ? 'Teleoperator'
        : pathname.includes('/user')
          ? 'Client'
          : 'Public';

  const titleMap = {
    Users: 'User directory',
    Rag: 'Knowledge base',
    Knowledge: 'Knowledge base',
    Agent: 'AI support agent',
    Feedback: 'Feedback review',
    Voice: 'Voice analysis',
    Teleoperators: 'Teleoperator analytics',
    Analyze: 'Voice scoring',
    Coaching: 'Coaching plan',
    History: 'Activity history',
    Messages: 'Direct messages',
    Marketplace: 'Operator marketplace',
    Tickets: 'Ticket center',
    Settings: 'Access settings',
    Desktop: 'Desktop monitoring',
    Availability: 'Availability planning',
  };

  return {
    role,
    kicker: role,
    title: titleMap[label] || label,
    description: 'A structured, responsive workspace with consistent controls, clean data sections, and production-ready spacing.',
    icon: Activity,
  };
}
