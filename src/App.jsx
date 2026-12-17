import React,{useEffect,useMemo,useState}from'react';
import { supabase } from './lib/supabase.js';
import{LayoutDashboard,MessageCircle,CalendarDays,BedDouble,BookOpen,ChartNoAxesCombined,Users,Settings,Bell,Search,Plus,MoreHorizontal,Check,Clock3,Bot,Send,Menu,X,Globe2,Activity,ShieldCheck,MapPin,ChevronDown,CheckCircle2,AlertCircle,Trash2,Edit3,Download,Upload,RotateCcw,Save,UserPlus,Building2,SlidersHorizontal,Languages,Phone,Mail,Calendar,ArrowUpRight}from'lucide-react';
const NAV=[['Overview',LayoutDashboard],['Inbox',MessageCircle],['Bookings',CalendarDays],['Rooms',BedDouble],['Knowledge Base',BookOpen],['Analytics',ChartNoAxesCombined],['Staff',Users],['Settings',Settings]];
const defaultSettings={hotelName:'Madras Hotel & Apartments',address:'KG 673 St, Kigali, Rwanda',phone:'+250 788 305 684',email:'',checkIn:'15:00',checkOut:'11:00',languages:['English','Kinyarwanda','French'],defaultLanguage:'en',handover:true,autoReply:false,timezone:'Africa/Kigali',currency:'RWF',notifications:true};
const fmtDate=d=>d?new Date(d+'T00:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'—';
const initials=s=>(s||'').split(' ').map(x=>x[0]).join('').slice(0,2).toUpperCase()||'NA';
function Avatar({text}){return <span className="avatar">{text}</span>}
function Pill({children}){let s=String(children||'');let cls=s.includes('Confirm')||s==='Reviewed'||s==='Active'?'green':s.includes('Pending')||s.includes('Needs')?'gold':s.includes('Human')||s==='Declined'||s==='Inactive'?'red':s==='AI handling'?'blue':'grey';return <span className={'pill '+cls}>{children}</span>}
function Card({children,className=''}){return <section className={'glass card '+className}>{children}</section>}
function Heading({kicker,title,sub,action}){return <div className="heading"><div><small className="kicker">{kicker}</small><h1>{title}</h1><p>{sub}</p></div>{action}</div>}
function Stat({label,value,trend,icon:Icon}){return <Card className="stat"><div className="statline"><small>{label}</small><span className="staticon"><Icon size={17}/></span></div><strong>{value}</strong><div className="trend">{trend}</div></Card>}
function Modal({title,kicker,children,onClose,onSubmit,submitLabel='Save changes'}){return <div className="modalbg" onMouseDown={onClose}><form className="modal glass" onSubmit={onSubmit} onMouseDown={e=>e.stopPropagation()}><button type="button" className="modalx" onClick={onClose}><X size={18}/></button><small className="kicker">{kicker}</small><h2>{title}</h2>{children}<div className="modalactions"><button type="button" className="outline" onClick={onClose}>Cancel</button><button className="primary" type="submit">{submitLabel} <Check size={15}/></button></div></form></div>}
function Field({label,children}){return <label className="field"><span>{label}</span>{children}</label>}
function Toolbar({children}){return <div className="toolbar">{children}</div>}
function Empty({text}){return <div className="empty"><Search size={22}/><p>{text}</p></div>}
function Header({page,onMenu,settings,employee,onSignOut}){return <header className="glass topbar"><button className="hamb" onClick={onMenu}><Menu/></button><div className="brandmark">M</div><div className="brandtext"><b>MADRAS</b><small>HOTEL & APARTMENTS</small></div><div className="divider"/><div className="pagetitle"><small>HOTEL OPERATIONS</small><b>{page}</b></div><div className="topright"><span className="demo"><i/> SUPABASE DATA</span><button className="round" title="Notifications"><Bell size={17}/></button><Avatar text={(employee?.full_name||'Staff').split(' ').map(part=>part[0]).join('').slice(0,2).toUpperCase()}/><span className="userlabel">{employee?.full_name||'Staff'}<small>{employee?.role||'Employee'}</small></span><button type="button" className="signout-button" title="Sign out" onClick={onSignOut}>Sign out</button></div></header>}
function dateKeyFor(value, timezone) {
  if (!value) return '';
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone || 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function analyticsDateKeys(data, period, timezone) {
  const today = dateKeyFor(new Date().toISOString(), timezone);
  if (period !== 'all') {
    const days = Number(period);
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - (days - index - 1));
      return date.toISOString().slice(0, 10);
    });
  }

  const createdDates = [
    ...(data.bookings || []).map(row => dateKeyFor(row.created_at, timezone)),
    ...(data.payments || []).map(row => dateKeyFor(row.created_at, timezone))
  ].filter(Boolean);
  const earliest = createdDates.sort()[0] || today;
  const start = new Date(`${earliest.slice(0, 7)}-01T00:00:00Z`);
  const end = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  const months = [];
  for (let date = start; date <= end; date.setUTCMonth(date.getUTCMonth() + 1)) {
    months.push(date.toISOString().slice(0, 7));
  }
  return months;
}
function analyticsBucket(value, period, timezone) {
  const date = dateKeyFor(value, timezone);
  return date ? (period === 'all' ? date.slice(0, 7) : date) : '';
}
function summarizeAnalytics(data, period, timezone) {
  const bookings = data.bookings || [];
  const rooms = data.rooms || [];
  const services = data.services || [];
  const payments = data.payments || [];
  const conversations = data.conversations || [];
  const messages = data.messages || [];
  const employees = data.employees || [];
  const lower = value => String(value || '').trim().toLowerCase();
  const countBy = (rows, getKey) => rows.reduce((counts, row) => {
    const key = getKey(row) || 'Unspecified';
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
  const keys = analyticsDateKeys(data, period, timezone);
  const activeRooms = rooms.filter(room => room.is_active === true);
  const activeRoomIds = new Set(activeRooms.map(room => room.id));
  const occupiedRoomsOn = day => new Set(bookings
    .filter(booking => ['confirmed', 'checked_in'].includes(lower(booking.status)))
    .filter(booking => lower(booking.resource_type) !== 'service')
    .filter(booking => !booking.service_id)
    .filter(booking => booking.room_id && activeRoomIds.has(booking.room_id))
    .filter(booking => {
      const checkIn = String(booking.check_in || '').slice(0, 10);
      const checkOut = String(booking.check_out || '').slice(0, 10);
      return checkIn && checkOut && checkIn <= day && checkOut > day;
    })
    .map(booking => booking.room_id)).size;
  const activeConversations = conversations.filter(conversation =>
    ['open', 'pending'].includes(lower(conversation.status))
  );
  const verifiedPayments = payments.filter(payment => lower(payment.status) === 'verified');
  const revenueByCurrency = verifiedPayments.reduce((totals, payment) => {
    const currency = payment.currency || 'Unspecified';
    if (payment.amount === null || payment.amount === undefined || payment.amount === '') return totals;
    const amount = Number(payment.amount);
    if (Number.isFinite(amount)) totals[currency] = (totals[currency] || 0) + amount;
    return totals;
  }, {});
  const revenueTrends = Object.keys(revenueByCurrency).map(currency => ({
    currency,
    values: keys.map(key => verifiedPayments
      .filter(payment => (payment.currency || 'Unspecified') === currency)
      .filter(payment => analyticsBucket(payment.created_at, period, timezone) === key)
      .reduce((sum, payment) => {
        if (payment.amount === null || payment.amount === undefined || payment.amount === '') return sum;
        const amount = Number(payment.amount);
        return sum + (Number.isFinite(amount) ? amount : 0);
      }, 0))
  }));
  const bookingTrend = keys.map(key => bookings.filter(booking =>
    analyticsBucket(booking.created_at, period, timezone) === key
  ).length);
  const labels = keys.map(key => period === 'all'
    ? new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
    : new Date(`${key}T00:00:00Z`).toLocaleDateString('en', { day: '2-digit', month: 'short', timeZone: 'UTC' })
  );

  return {
    totalBookings: bookings.length,
    confirmedBookings: bookings.filter(booking => ['confirmed', 'checked_in', 'checked_out'].includes(lower(booking.status))).length,
    pendingBookings: bookings.filter(booking => lower(booking.status).startsWith('pending')).length,
    cancelledBookings: bookings.filter(booking => ['cancelled', 'canceled'].includes(lower(booking.status))).length,
    checkedInBookings: bookings.filter(booking => lower(booking.status) === 'checked_in').length,
    checkedOutBookings: bookings.filter(booking => lower(booking.status) === 'checked_out').length,
    bookingStatuses: countBy(bookings, booking => booking.status),
    bookingSources: countBy(bookings, booking => booking.source),
    bookingTrend,
    revenueByCurrency,
    revenueTrends,
    verifiedPaymentCount: verifiedPayments.length,
    pendingPaymentCount: payments.filter(payment => ['submitted', 'awaiting_verification'].includes(lower(payment.status))).length,
    rejectedPaymentCount: payments.filter(payment => lower(payment.status) === 'rejected').length,
    activeRooms: activeRooms.length,
    totalRooms: rooms.length,
    occupiedRooms: occupiedRoomsOn(dateKeyFor(new Date().toISOString(), timezone)),
    occupancyTrend: keys.map(occupiedRoomsOn),
    activeServices: services.filter(service => service.is_active === true).length,
    activeConversations: activeConversations.length,
    totalConversations: conversations.length,
    openConversations: conversations.filter(conversation => lower(conversation.status) === 'open').length,
    pendingConversations: conversations.filter(conversation => lower(conversation.status) === 'pending').length,
    resolvedConversations: conversations.filter(conversation => lower(conversation.status) === 'resolved').length,
    conversationsByChannel: countBy(conversations, conversation => conversation.channel),
    guestMessages: messages.filter(message => lower(message.sender_type) === 'guest').length,
    staffMessages: messages.filter(message => lower(message.sender_type) === 'employee').length,
    assistantMessages: messages.filter(message => lower(message.sender_type) === 'assistant').length,
    employeeCount: employees.length,
    bookingLabels: labels
  };
}
function Overview({analytics,analyticsLoading,analyticsError,chats,conversationsLoading,conversationsError,setPage,setModal,timezone}) {
  const summary = analytics ? summarizeAnalytics(analytics, '7', timezone) : null;
  return <>
    <div className="welcome"><div><small className="kicker">KIGALI, RWANDA · HOTEL OPERATIONS</small><h1>Good day, Reception <em>✦</em></h1><p>Live booking, conversation and room activity.</p></div><button className="primary" onClick={()=>setModal('booking')}><Plus size={16}/> New enquiry</button></div>
    {analyticsLoading&&<div className="notice">Loading dashboard metrics...</div>}
    {analyticsError&&<div className="notice" role="alert">{analyticsError}</div>}
    {summary&&<div className="stats"><Stat label="TOTAL BOOKINGS" value={summary.totalBookings} trend="Supabase records" icon={CalendarDays}/><Stat label="PENDING RESERVATIONS" value={summary.pendingBookings} trend="Current database statuses" icon={Clock3}/><Stat label="ROOM OCCUPANCY" value={`${summary.occupiedRooms} / ${summary.activeRooms}`} trend="Unique active rooms occupied today" icon={BedDouble}/><Stat label="ACTIVE CONVERSATIONS" value={summary.activeConversations} trend="Open or pending" icon={MessageCircle}/></div>}
    <div className="grid-two"><Card><div className="cardhead"><div><small className="kicker">BOOKING ACTIVITY</small><h3>Bookings over time</h3><p>Daily records from Supabase</p></div></div>{summary?<><LineChart values={summary.bookingTrend}/><div className="days">{summary.bookingLabels.map((label,index)=><span key={`${label}-${index}`}>{label}</span>)}</div>{!summary.totalBookings&&<p className="muted">No booking records are available.</p>}</>:!analyticsError&&<p className="muted">Metrics will appear when data is available.</p>}</Card><Card className="performance"><small className="kicker">LIVE OPERATIONS</small><div className="perfhead"><span className="orb"><Activity/></span><div><h3>Current activity</h3><p>Conversation statuses from Supabase</p></div></div>{summary&&<><div className="bigcount">{summary.activeConversations}<small>Open or pending conversations</small></div><div className="perfstats"><div><b>{summary.resolvedConversations}</b><small>Resolved</small></div><div><b>{summary.activeServices}</b><small>Active services</small></div><div><b>{summary.employeeCount}</b><small>Employees</small></div></div></>}<button className="linkbtn" onClick={()=>setPage('Analytics')}>View analytics ↗</button></Card></div>
    <div className="grid-two lower"><Card><div className="cardhead"><div><small className="kicker">LATEST ACTIVITY</small><h3>Recent conversations</h3></div><button className="linkbtn" onClick={()=>setPage('Inbox')}>View inbox ↗</button></div>{chats.slice(0,4).map(chat=><div className="activity" key={chat.id}><Avatar text={chat.initials}/><div className="grow"><b>{chat.name}</b><p>{chat.preview}</p></div><div className="rightmeta"><small>{chat.time}</small><Pill>{chat.status}</Pill></div></div>)}{conversationsLoading&&<p className="muted">Loading conversations...</p>}{conversationsError&&<p className="formnote" role="alert">{conversationsError}</p>}{!chats.length&&!conversationsLoading&&!conversationsError&&<Empty text="No conversations are available."/>}</Card><Card><small className="kicker">BOOKING PIPELINE</small><h3>Booking status</h3>{summary?Object.entries(summary.bookingStatuses).map(([status,count])=><div className="barrow" key={status}><div><span>{status}</span><b>{count}</b></div><div className="bar"><i className="gold" style={{width:(summary.totalBookings?count/summary.totalBookings*100:0)+'%'}}/></div></div>):!analyticsError&&<p className="muted">Loading booking statuses...</p>}<button className="outline full" onClick={()=>setPage('Bookings')}>Manage enquiries ↗</button></Card></div>
  </>;
}
function LineChart({values}){const max=Math.max(...values,1);const pts=values.map((value,index)=>`${values.length===1?300:index*600/(values.length-1)},${150-value/max*135}`).join(' ');return <div className="chart"><div className="yaxis">{[1,.75,.5,.25,0].map((scale,index)=><span key={index}>{Math.round(max*scale)}</span>)}</div><svg viewBox="0 0 600 160" preserveAspectRatio="none"><defs><linearGradient id="shade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#d9c69f" stopOpacity=".3"/><stop offset="1" stopColor="#d9c69f" stopOpacity="0"/></linearGradient></defs>{[0,1,2,3,4].map(n=><line key={n} x1="0" y1={n*40} x2="600" y2={n*40} stroke="#ffffff18"/>)}{values.length>0&&<polygon points={`0,160 ${pts} 600,160`} fill="url(#shade)"/>}{values.length>0&&<polyline points={pts} fill="none" stroke="#d9c69f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>}</svg></div>}
function Inbox({
  conversations,
  activeConversation,
  setActiveConversation,
  conversationMessages,
  conversationsLoading,
  conversationsError,
  messagesLoading,
  messagesError,
  employee,
  onRefresh,
  onStatusChange,
  onAssignmentChange,
  onControlChange,
  onSendMessage
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [channelFilter, setChannelFilter] = useState('All');
  const [assignmentFilter, setAssignmentFilter] = useState('All');
  const [reply, setReply] = useState('');
  const [actionError, setActionError] = useState('');
  const visible = conversations.filter(conversation => {
    const guestName = conversation.guests?.full_name || 'Guest';
    const matchesSearch = `${guestName} ${conversation.guests?.email || ''} ${conversation.guests?.phone || ''} ${conversation.channel || ''}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus = filter === 'All' || conversation.status === filter;
    const matchesChannel = channelFilter === 'All' || conversation.channel === channelFilter;
    const matchesAssignment = assignmentFilter === 'All'
      || (assignmentFilter === 'Unread' && Number(conversation.unread_count || 0) > 0)
      || (assignmentFilter === 'Assigned' && conversation.assigned_to)
      || (assignmentFilter === 'Unassigned' && !conversation.assigned_to);
    return matchesSearch && matchesStatus && matchesChannel && matchesAssignment;
  });

  async function send(e) {
    e.preventDefault();
    if (!reply.trim() || !activeConversation) return;

    try {
      await onSendMessage(activeConversation.id, reply);
      setReply('');
      setActionError('');
    } catch (error) {
      setActionError(error.message || 'Could not save the internal message.');
    }
  }

  async function changeStatus(status) {
    try {
      await onStatusChange(activeConversation.id, status);
      setActionError('');
    } catch (error) {
      setActionError(error.message || 'Could not update conversation status.');
    }
  }

  async function changeAssignment(assignedTo) {
    try {
      await onAssignmentChange(
        activeConversation.id,
        Boolean(employee?.id && assignedTo === employee.id)
      );
      setActionError('');
    } catch (error) {
      setActionError(error.message || 'Could not update conversation assignment.');
    }
  }

  async function changeControl(updates) {
    try {
      await onControlChange(activeConversation.id, updates);
      setActionError('');
    } catch (error) {
      setActionError(error.message || 'Could not update conversation controls.');
    }
  }

  async function refresh() {
    try {
      await onRefresh();
      setActionError('');
    } catch (error) {
      setActionError(error.message || 'Could not refresh the inbox.');
    }
  }

  return (
    <>
      <Heading
        kicker="GUEST COMMUNICATION"
        title="Shared inbox"
        sub="Review conversations from connected channels. Staff notes are saved internally and are not sent to guests."
      />
      {conversationsError && (
        <div className="notice" role="alert">
          <AlertCircle size={17}/>{conversationsError}
        </div>
      )}
      <div className="glass inbox">
        <div className="chatlist">
          <div className="listtitle">
            Conversations <span>{conversations.length}</span>
            <button
              type="button"
              className="iconbtn"
              title="Refresh conversations"
              onClick={refresh}
            >
              <RotateCcw size={15}/>
            </button>
          </div>
          <div className="search">
            <Search size={15}/>
            <input
              placeholder="Search conversations"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <select
            className="wide-select"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          >
            <option value="All">All</option>
            <option value="open">Open</option>
            <option value="pending">Pending</option>
            <option value="resolved">Resolved</option>
          </select>
          <div className="inboxfilters">
            <select value={channelFilter} onChange={e => setChannelFilter(e.target.value)} aria-label="Channel filter">
              <option value="All">All channels</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="instagram">Instagram</option>
              <option value="messenger">Facebook Messenger</option>
            </select>
            <select value={assignmentFilter} onChange={e => setAssignmentFilter(e.target.value)} aria-label="Assignment filter">
              <option value="All">All conversations</option>
              <option value="Unread">Unread</option>
              <option value="Assigned">Assigned</option>
              <option value="Unassigned">Unassigned</option>
            </select>
          </div>
          <div className="chatitems">
            {conversationsLoading ? (
              <div className="empty">Loading conversations...</div>
            ) : visible.map(conversation => {
              const guestName = conversation.guests?.full_name || 'Guest';
              const initialsText = initials(guestName);
              const channel = conversation.channel || 'unknown';
              return (
                <button
                  className={'chatitem ' + (activeConversation?.id === conversation.id ? 'selected' : '')}
                  key={conversation.id}
                  onClick={() => setActiveConversation(conversation)}
                >
                  <Avatar text={initialsText}/>
                  <div className="grow">
                    <b>{guestName}</b>
                    <p>{channel.charAt(0).toUpperCase() + channel.slice(1)}</p>
                    <small>{conversation.status} · {conversation.last_message_at ? new Date(conversation.last_message_at).toLocaleString() : 'No messages yet'}</small>
                  </div>
                </button>
              );
            })}
            {!conversationsLoading && !visible.length && (
              <Empty text="No matching conversations."/>
            )}
          </div>
        </div>
        {activeConversation ? (
          <div className="thread">
            <div className="threadhead">
              <Avatar text={initials(activeConversation.guests?.full_name || 'Guest')}/>
              <div className="grow">
                <b>{activeConversation.guests?.full_name || 'Guest'}</b>
                <small>
                  <i/> {activeConversation.channel || 'Unknown channel'}
                  {activeConversation.guests?.preferred_language
                    ? ` · ${activeConversation.guests.preferred_language}`
                    : ''}
                  {' · '}{activeConversation.handling_state === 'staff_handled' ? 'Staff handled' : 'AI handling disabled/unverified'}
                </small>
              </div>
              <select
                value={activeConversation.status}
                onChange={e => changeStatus(e.target.value)}
                aria-label="Conversation status"
              >
                <option value="open">Open</option>
                <option value="pending">Pending</option>
                <option value="resolved">Resolved</option>
              </select>
              <select
                value={activeConversation.assigned_to || ''}
                onChange={e => changeAssignment(e.target.value)}
                aria-label="Conversation assignment"
              >
                <option value="">Unassigned</option>
                {activeConversation.assigned_to &&
                  activeConversation.assigned_to !== employee?.id && (
                    <option value={activeConversation.assigned_to}>
                      Assigned to another employee
                    </option>
                  )}
                {employee?.id && activeConversation.assigned_to !== employee.id && (
                  <option value={employee.id}>Assign to me</option>
                )}
                {employee?.id && activeConversation.assigned_to === employee.id && (
                  <option value={employee.id}>Assigned to me</option>
                )}
              </select>
              <button
                type="button"
                className="outline"
                onClick={() => changeControl({
                  ai_enabled: true,
                  staff_takeover: false
                })}
              >
                Let AI handle
              </button>
              <button
                type="button"
                className="outline"
                onClick={() => changeControl({
                  staff_takeover: activeConversation.handling_state !== 'staff_handled'
                })}
              >
                {activeConversation.handling_state === 'staff_handled' ? 'Return to AI' : 'Take over'}
              </button>
            </div>
            <div className="bubbles">
              {messagesLoading ? (
                <div className="empty">Loading messages...</div>
              ) : conversationMessages.map(message => (
                <div
                  className={'bubble ' + (message.sender_type === 'guest' ? 'incoming' : 'outgoing')}
                  key={message.id}
                >
                  <small>
                    {message.sender_type === 'guest'
                      ? activeConversation.guests?.full_name || 'Guest'
                      : message.sender_type === 'assistant'
                        ? 'AI Concierge'
                        : message.sender_type === 'employee'
                          ? 'Staff'
                          : 'System'}
                  </small>
                  <p>{message.content}</p>
                  <time>
                    {new Date(message.created_at).toLocaleString()}
                    {message.delivery_status ? ` · ${message.delivery_status}` : ''}
                  </time>
                </div>
              ))}
              {messagesError && <p className="formnote" role="alert">{messagesError}</p>}
              {actionError && <p className="formnote" role="alert">{actionError}</p>}
              <div className="aiwarning">
                <AlertCircle size={15}/>
                Messages are sent through the selected Meta channel only after Meta confirms acceptance.
              </div>
            </div>
            <form className="composer" onSubmit={send}>
              <input
                placeholder="Reply through the connected Meta channel..."
                value={reply}
                onChange={e => setReply(e.target.value)}
              />
              <button
                className="primary"
                type="submit"
                disabled={!employee?.id || messagesLoading}
                title="Save internal note"
              >
                <Send size={15}/>
              </button>
            </form>
          </div>
        ) : (
          <Empty text={conversationsLoading ? 'Loading conversations...' : 'Select a conversation to view its messages.'}/>
        )}
      </div>
    </>
  );
}
function Bookings({bookings,setBookings,setModal,setEditing,toast}) {
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('All');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const rows=bookings.filter(b=>(String(b.guest||'')+String(b.id||'')+String(b.room||'')+String(b.status||'')+String(b.source||'')).toLowerCase().includes(search.toLowerCase())&&(status==='All'||b.status===status)&&(!from||b.checkIn>=from)&&(!to||b.checkIn<=to));
  async function updateStatus(booking,nextStatus) {
    const {error}=await supabase.from('bookings').update({status:nextStatus,updated_at:new Date().toISOString()}).eq('id',booking.db_id||booking.id);
    if(error){toast(error.message);return;}
    setBookings(old=>old.map(item=>item.id===booking.id?{...item,status:nextStatus}:item));
  }
  async function cancelBooking(booking) {
    if(!window.confirm('Cancel this booking without deleting its history?'))return;
    await updateStatus(booking,'cancelled');
  }
  async function placeHold(booking) {
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const {error}=await supabase.from('bookings').update({
      status:'held',
      hold_created_at:new Date().toISOString(),
      hold_expires_at:expiresAt,
      updated_at:new Date().toISOString()
    }).eq('id',booking.db_id||booking.id);
    if(error){toast(error.message);return;}
    setBookings(old=>old.map(item=>item.id===booking.id?{
      ...item,
      status:'held',
      hold_expires_at:expiresAt
    }:item));
    toast('15-minute hold placed.');
  }
  async function confirmBooking(booking) {
    const {error}=await supabase.rpc('confirm_booking_after_payment',{p_booking_id:booking.db_id||booking.id});
    if(error){toast(error.message);return;}
    await updateStatus(booking,'confirmed');
  }
  function edit(booking){setModal('booking',booking)}
  return (
    <>
      <Heading kicker="RESERVATION MANAGEMENT" title="Bookings" sub="Real Supabase booking records." action={<button className="primary" onClick={()=>{setEditing(null);setModal('booking')}}><Plus size={16}/> Add booking</button>}/>
      <Toolbar><div className="search"><Search size={15}/><input placeholder="Search guest, reference, room or source" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={status} onChange={e=>setStatus(e.target.value)}><option>All</option>{[...new Set(bookings.map(b=>b.status).filter(Boolean))].map(value=><option key={value} value={value}>{value}</option>)}</select><label className="datefilter">From <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="datefilter">To <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button className="outline" onClick={()=>{setSearch('');setStatus('All');setFrom('');setTo('')}}><RotateCcw size={14}/> Reset</button></Toolbar>
      <Card className="tablecard"><div className="tabletitle"><div><h3>All bookings <span>{rows.length}</span></h3><p>Database records</p></div></div><div className="tablewrap"><table><thead><tr><th>GUEST / REFERENCE</th><th>DATES</th><th>ROOM TYPE</th><th>GUESTS</th><th>STATUS</th><th>SOURCE</th><th>ASSISTANCE</th><th>ACTIONS</th></tr></thead><tbody>{rows.map(booking=><tr key={booking.id}><td><b>{booking.guest}</b><small>{booking.id}</small></td><td>{fmtDate(booking.checkIn)} – {fmtDate(booking.checkOut)}</td><td>{booking.requested_room_type||booking.room}</td><td>{booking.guests}</td><td><select value={booking.status||''} onChange={e=>updateStatus(booking,e.target.value)}>{[booking.status,'pending','held','confirmed','checked_in','checked_out','cancelled'].filter((value,index,array)=>value&&array.indexOf(value)===index).map(value=><option key={value} value={value}>{value}</option>)}</select>{booking.status==='held'&&booking.hold_expires_at&&<small>Expires {new Date(booking.hold_expires_at).toLocaleString()}</small>}</td><td>{booking.source||'—'}</td><td>{booking.assistance_type||'—'}</td><td><button className="iconbtn" title="Edit booking" onClick={()=>edit(booking)}><Edit3 size={15}/></button><button className="outline" onClick={()=>placeHold(booking)}>Hold</button><button className="outline" onClick={()=>confirmBooking(booking)}>Confirm</button><button className="iconbtn danger" title="Cancel booking" onClick={()=>cancelBooking(booking)}><Trash2 size={15}/></button></td></tr>)}</tbody></table>{!rows.length&&<Empty text="No bookings match these filters."/>}</div></Card>
      <div className="notice"><ShieldCheck size={17}/> Cancelling updates booking history; it does not delete the record.</div>
    </>
  );
}
function Rooms({rooms,setRooms,setModal,setEditing,toast}) {
  async function deactivateRoom(room) {
    if (!window.confirm(`Deactivate ${room.room_number || room.name}?`)) return;
    const { error } = await supabase.from('rooms').update({ is_active:false }).eq('id',room.id);
    if (error) {toast(error.message);return;}
    setRooms(old=>old.map(item=>item.id===room.id?{...item,active:false}:item));
    toast('Room deactivated.');
  }
  return (
    <>
      <Heading kicker="ROOM INVENTORY" title="Rooms" sub="Manage physical hotel rooms in Supabase." action={<button className="primary" onClick={()=>{setEditing(null);setModal('room')}}><Plus size={16}/> Add room</button>}/>
      <div className="roomgrid">{rooms.map((room,index)=><Card className="room" key={room.id}><div className={'roomart r'+(index%3)}><BedDouble size={32}/><small>ROOM {room.room_number||room.name}</small></div><div className="roomtitle"><h3>{room.room_number||room.name}</h3><Pill>{room.active?'Active':'Inactive'}</Pill></div><span>{room.room_type||'Room type'} · Capacity: {room.capacity} guests</span><p>{room.description||'No description added.'}</p><div className="roommeta"><span>{room.rate!==''&&room.rate!=null?`${room.rate} ${room.currency||'RWF'} / night`:'Rate not configured'}</span><div><button className="iconbtn" onClick={()=>{setModal('room',room)}}><Edit3 size={15}/></button><button className="iconbtn danger" onClick={()=>deactivateRoom(room)}><Trash2 size={15}/></button></div></div></Card>)}{!rooms.length&&<Empty text="No physical rooms are configured."/>}</div>
      <div className="notice"><AlertCircle size={17}/> Room deactivation preserves historical room records and avoids permanent deletion.</div>
    </>
  );
}
function Knowledge({items,setItems,setModal,setEditing,toast}){const[search,setSearch]=useState(''),[category,setCategory]=useState('All');const rows=items.filter(x=>(x.title+x.body+x.category).toLowerCase().includes(search.toLowerCase())&&(category==='All'||x.category===category));return <><Heading kicker="AI TRAINING & HOTEL INFORMATION" title="Knowledge base" sub="Manage approved hotel information that a future concierge can use to answer guest questions." action={<button className="primary" onClick={()=>{setEditing(null);setModal('knowledge')}}><Plus size={16}/> Add information</button>}/><div className="kbsummary"><Card><small>ARTICLES</small><b>{items.length}</b></Card><Card><small>PUBLISHED</small><b>{items.filter(x=>x.published).length}</b></Card><Card><small>DRAFTS</small><b>{items.filter(x=>!x.published).length}</b></Card></div><Toolbar><div className="search"><Search size={15}/><input placeholder="Search hotel information" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={category} onChange={e=>setCategory(e.target.value)}><option>All</option>{[...new Set(items.map(x=>x.category))].map(x=><option key={x}>{x}</option>)}</select></Toolbar>{rows.map(item=><Card className="kbitem" key={item.id}><BookOpen/><div className="grow"><small>{item.category} · {item.published?'● Published':'○ Draft'}</small><h3>{item.title}</h3><p>{item.body}</p></div><button className="outline" onClick={()=>setItems(old=>old.map(x=>x.id===item.id?{...x,published:!x.published}:x))}>{item.published?'Unpublish':'Publish'}</button><button className="iconbtn" title="Edit" onClick={()=>{setModal('knowledge',item)}}><Edit3 size={15}/></button><button className="iconbtn danger" title="Delete" onClick={()=>{if(confirm('Delete this knowledge article?')){setItems(old=>old.filter(x=>x.id!==item.id));toast('Knowledge article deleted.')}}}><Trash2 size={15}/></button></Card>)}{!rows.length&&<Empty text="No matching knowledge articles."/>}</>}
function MetaIntegrationsCard({integrations,loading,error,onConnect,onDisconnect}) {
  const labels = {
    whatsapp: 'WhatsApp Business',
    instagram: 'Instagram',
    messenger: 'Facebook Messenger'
  };
  return (
    <Card>
      <div className="settinghead">
        <ShieldCheck/>
        <div>
          <h3>Meta integrations</h3>
          <p>Official OAuth connections and live webhook health</p>
        </div>
      </div>
      {loading && <div className="notice">Loading connection status...</div>}
      {error && <div className="notice" role="alert">{error}</div>}
      {['whatsapp','instagram','messenger'].map(channel => {
        const integration = integrations.find(item => item.channel === channel);
        const status = integration?.connection_status || 'disconnected';
        return (
          <div className="integrationline meta-integration" key={channel}>
            <div>
              <b>{labels[channel]}</b>
              <small>{integration?.account_name || 'No account connected'}</small>
              {integration?.phone_number_id && <small>Phone number ID: {integration.phone_number_id}</small>}
              {integration?.page_id && <small>Page ID: {integration.page_id}</small>}
              {integration?.instagram_account_id && <small>Instagram account ID: {integration.instagram_account_id}</small>}
              {integration?.last_webhook_at && <small>Last webhook: {new Date(integration.last_webhook_at).toLocaleString()}</small>}
              {integration?.last_outgoing_at && <small>Last outgoing: {new Date(integration.last_outgoing_at).toLocaleString()}</small>}
              {integration?.token_expires_at && <small>Authorization expires: {new Date(integration.token_expires_at).toLocaleString()}</small>}
              {integration?.last_error && <small className="integration-error">{integration.last_error}</small>}
            </div>
            <Pill>{status.replaceAll('_',' ').replace(/\b\w/g, letter => letter.toUpper())}</Pill>
            {status === 'connected' ? (
              <button type="button" className="outline dangertext" onClick={() => onDisconnect(channel)}>Disconnect</button>
            ) : (
              <button type="button" className="outline" onClick={() => onConnect(channel)}>
                {status === 'authorization_expired' ? 'Reconnect' : 'Connect'}
              </button>
            )}
          </div>
        );
      })}
    </Card>
  );
}
function PaymentVerification({employee}) {
  const [methods,setMethods] = useState([]);
  const [payments,setPayments] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  async function loadPayments() {
    setLoading(true);
    setError('');
    const [methodResult,paymentResult] = await Promise.all([
      supabase.from('payment_methods').select('*').order('created_at',{ascending:false}),
      supabase.from('payments').select('*').order('created_at',{ascending:false})
    ]);
    if (methodResult.error) setError(methodResult.error.message);
    if (paymentResult.error) setError(paymentResult.error.message);
    setMethods(methodResult.data || []);
    setPayments(paymentResult.data || []);
    setLoading(false);
  }
  useEffect(()=>{loadPayments()},[]);
  async function verifyPayment(payment) {
    const { error } = await supabase.from('payments').update({
      status:'verified',
      verified_by:employee?.id,
      verified_at:new Date().toISOString()
    }).eq('id',payment.id);
    if (error) {setError(error.message);return;}
    await loadPayments();
  }
  async function rejectPayment(payment) {
    const reason=window.prompt('Required rejection reason');
    if (!reason?.trim()) return;
    const { error } = await supabase.from('payments').update({
      status:'rejected',
      rejection_reason:reason.trim(),
      verified_by:employee?.id,
      verified_at:new Date().toISOString()
    }).eq('id',payment.id);
    if (error) {setError(error.message);return;}
    await loadPayments();
  }
  async function openReceipt(payment) {
    const path=payment.receipt_path||payment.receipt_url;
    if (!path) {setError('No receipt is attached to this payment.');return;}
    if (/^https?:\/\//i.test(path)) {
      setError('Permanent public receipt URLs are not supported.');
      return;
    }
    const { data,error }=await supabase.storage
      .from('payment-receipts')
      .createSignedUrl(path,3600);
    if (error) {setError(error.message);return;}
    window.open(data.signedUrl,'_blank','noopener,noreferrer');
  }
  async function submitReceipt(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const allowed = ['application/pdf','image/jpeg','image/png'];
    if (!allowed.includes(file.type)) {
      setError('Receipts must be PDF, JPG, JPEG or PNG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Receipt size must be 10 MB or less.');
      return;
    }
    const bookingReference = window.prompt('Booking reference');
    if (!bookingReference?.trim()) return;
    const amountText = window.prompt('Payment amount');
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid positive payment amount.');
      return;
    }
    const { data: booking } = await supabase
      .from('bookings')
      .select('id')
      .or(`booking_reference.eq.${bookingReference.trim()},reference.eq.${bookingReference.trim()}`)
      .maybeSingle();
    if (!booking?.id) {
      setError('Booking reference was not found.');
      return;
    }
    const path = `${booking.id}/${crypto.randomUUID()}-${file.name}`;
    const { error: uploadError } = await supabase.storage
      .from('payment-receipts')
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      setError(uploadError.message);
      return;
    }
    const { error: insertError } = await supabase.from('payments').insert({
      booking_id: booking.id,
      amount,
      status: 'submitted',
      receipt_path: path,
      submitted_at: new Date().toISOString()
    });
    if (insertError) {
      await supabase.storage.from('payment-receipts').remove([path]);
      setError(insertError.message);
      return;
    }
    await loadPayments();
  }
  return (
    <Card className="tablecard">
      <div className="tabletitle"><div><h3>Payment Verification Centre</h3><p>Real payment records and private receipts</p></div><button type="button" className="outline" onClick={loadPayments}><RotateCcw size={15}/> Refresh</button></div>
      <div className="settingssave">
        <span className="muted">Upload a private PDF, JPG, JPEG or PNG receipt (maximum 10 MB).</span>
        <label className="outline">
          <Upload size={15}/> Submit receipt
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={submitReceipt} hidden/>
        </label>
      </div>
      {loading&&<div className="notice">Loading payments...</div>}
      {error&&<div className="notice" role="alert">{error}</div>}
      <div className="tablewrap"><table><thead><tr><th>REFERENCE</th><th>METHOD</th><th>AMOUNT</th><th>SUBMITTED</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{payments.map(payment=><tr key={payment.id}><td><b>{payment.booking_reference||payment.booking_id||payment.id}</b><small>{payment.transaction_reference||'No transaction reference'}</small></td><td>{payment.payment_method_name||payment.payment_method_id||'—'}</td><td>{payment.amount||'—'} {payment.currency||''}</td><td>{payment.created_at?new Date(payment.created_at).toLocaleString():''}</td><td><Pill>{payment.status||'unknown'}</Pill></td><td><button type="button" className="outline" onClick={()=>openReceipt(payment)}>Receipt</button>{payment.status!=='verified'&&<><button type="button" className="outline" onClick={()=>verifyPayment(payment)}>Verify</button><button type="button" className="outline" onClick={()=>rejectPayment(payment)}>Reject</button></>}</td></tr>)}</tbody></table>{!loading&&!payments.length&&<Empty text="No payment submissions are available."/>}</div>
      <p className="muted">Enabled payment methods: {methods.filter(method=>method.is_active!==false&&method.enabled!==false).length}.</p>
    </Card>
  );
}
function Analytics({data,loading,error,timezone,onRefresh}) {
  const [period,setPeriod]=useState('30');
  const summary=useMemo(()=>data?summarizeAnalytics(data,period,timezone):null,[data,period,timezone]);
  const channelCount=channel=>data?.conversations.filter(conversation=>String(conversation.channel||'').toLowerCase().includes(channel)).length||0;
  const sourceMax=summary?Math.max(...Object.values(summary.bookingSources),1):1;
  async function refresh(){await onRefresh()}

  return <>
    <Heading kicker="PERFORMANCE & INSIGHTS" title="Analytics" sub="Live booking, payment, room, service and conversation metrics from Supabase." action={<button className="outline" onClick={refresh} disabled={loading}><RotateCcw size={15}/> Refresh</button>}/>
    {loading&&<div className="notice">Loading analytics records...</div>}
    {error&&<div className="notice" role="alert">{error}</div>}
    {summary&&<>
      <Toolbar><span className="muted">Reporting window</span><select value={period} onChange={event=>setPeriod(event.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All records</option></select><span className="demo">SUPABASE DATA</span></Toolbar>
      <div className="stats"><Stat label="TOTAL BOOKINGS" value={summary.totalBookings} trend={`${summary.confirmedBookings} confirmed / checked out`} icon={CalendarDays}/><Stat label="VERIFIED REVENUE" value={Object.entries(summary.revenueByCurrency).map(([currency,amount])=>`${amount.toLocaleString()} ${currency}`).join(' · ')||'—'} trend={`${summary.verifiedPaymentCount} verified payments`} icon={ArrowUpRight}/><Stat label="ROOM OCCUPANCY" value={`${summary.occupiedRooms} / ${summary.activeRooms}`} trend="Unique active physical rooms today" icon={BedDouble}/><Stat label="ACTIVE CONVERSATIONS" value={summary.activeConversations} trend={`${summary.totalConversations} total conversations`} icon={MessageCircle}/></div>
      <div className="grid-two"><Card><small className="kicker">BOOKING TRENDS</small><h3>Bookings over time</h3><LineChart values={summary.bookingTrend}/><div className="days">{summary.bookingLabels.map((label,index)=><span key={`${label}-${index}`}>{label}</span>)}</div>{!summary.totalBookings&&<p className="muted">No booking records are available.</p>}</Card><Card><small className="kicker">REVENUE TRENDS</small><h3>Verified revenue by currency</h3>{summary.revenueTrends.map(trend=><div key={trend.currency}><div className="tabletitle"><b>{trend.currency}</b><span>{(summary.revenueByCurrency[trend.currency]||0).toLocaleString()} {trend.currency}</span></div><LineChart values={trend.values}/><div className="days">{summary.bookingLabels.map((label,index)=><span key={`${trend.currency}-${label}-${index}`}>{label}</span>)}</div></div>)}{!summary.revenueTrends.length&&<Empty text="No verified payments are available."/>}</Card></div>
      <div className="grid-two lower"><Card><small className="kicker">BOOKING OUTCOMES</small><h3>Status breakdown</h3><div className="barrow"><div><span>Pending reservations</span><b>{summary.pendingBookings}</b></div></div><div className="barrow"><div><span>Cancelled</span><b>{summary.cancelledBookings}</b></div></div><div className="barrow"><div><span>Checked in</span><b>{summary.checkedInBookings}</b></div></div><div className="barrow"><div><span>Checked out</span><b>{summary.checkedOutBookings}</b></div></div>{Object.entries(summary.bookingStatuses).map(([status,count])=><div className="barrow" key={status}><div><span>{status}</span><b>{count}</b></div><div className="bar"><i className="gold" style={{width:(summary.totalBookings?count/summary.totalBookings*100:0)+'%'}}/></div></div>)}</Card><Card><small className="kicker">BOOKING SOURCES</small><h3>Source breakdown</h3>{Object.entries(summary.bookingSources).map(([source,count])=><div className="barrow" key={source}><div><span>{source}</span><b>{count}</b></div><div className="bar"><i className="blue" style={{width:(count/sourceMax*100)+'%'}}/></div></div>)}{!summary.totalBookings&&<Empty text="No booking sources are available."/>}</Card></div>
      <div className="grid-two lower"><Card><small className="kicker">PAYMENT VERIFICATION</small><h3>Payment status</h3><div className="barrow"><div><span>Verified payments</span><b>{summary.verifiedPaymentCount}</b></div></div><div className="barrow"><div><span>Awaiting verification</span><b>{summary.pendingPaymentCount}</b></div></div><div className="barrow"><div><span>Rejected payments</span><b>{summary.rejectedPaymentCount}</b></div></div><p className="muted">Only verified payments contribute to revenue. Currency totals are shown separately.</p></Card><Card><small className="kicker">ROOMS & SERVICES</small><h3>Active inventory</h3><div className="barrow"><div><span>Active rooms</span><b>{summary.activeRooms} / {summary.totalRooms}</b></div></div><div className="barrow"><div><span>Rooms occupied today</span><b>{summary.occupiedRooms} / {summary.activeRooms}</b></div></div><div className="barrow"><div><span>Active services</span><b>{summary.activeServices}</b></div></div><p className="muted">Occupancy includes unique active physical rooms with confirmed or checked-in bookings.</p></Card></div>
      <div className="grid-two lower"><Card><small className="kicker">CONVERSATIONS</small><h3>By status and channel</h3><div className="barrow"><div><span>Open</span><b>{summary.openConversations}</b></div></div><div className="barrow"><div><span>Pending</span><b>{summary.pendingConversations}</b></div></div><div className="barrow"><div><span>Resolved</span><b>{summary.resolvedConversations}</b></div></div><div className="barrow"><div><span>WhatsApp</span><b>{channelCount('whatsapp')}</b></div></div><div className="barrow"><div><span>Instagram</span><b>{channelCount('instagram')}</b></div></div><div className="barrow"><div><span>Messenger</span><b>{channelCount('messenger')}</b></div></div></Card><Card><small className="kicker">MESSAGE ACTIVITY</small><h3>Messages by sender</h3><div className="barrow"><div><span>Guest messages</span><b>{summary.guestMessages}</b></div></div><div className="barrow"><div><span>Staff messages</span><b>{summary.staffMessages}</b></div></div><div className="barrow"><div><span>Assistant messages</span><b>{summary.assistantMessages}</b></div></div><div className="barrow"><div><span>Employees</span><b>{summary.employeeCount}</b></div></div><p className="muted">Message records are counts only; delivery through Meta is not inferred.</p></Card></div>
    </>}
  </>;
}function Staff({staffMembers,loading,error,employee,onRefresh}) {
  const manager = employee?.role === 'manager';
  async function invokeStaffAdmin(action, payload) {
    if (!manager) throw new Error('Only the manager can manage staff accounts.');
    const { data, error } = await supabase.functions.invoke('staff-admin', {
      body: { action, ...payload }
    });
    if (error) throw error;
    if (data?.success === false) throw new Error(data?.error || 'Staff administration failed.');
  }
  async function createReceptionist() {
    const fullName = window.prompt('Receptionist full name');
    if (!fullName) return;
    const username = window.prompt('Receptionist username');
    if (!username) return;
    const email = window.prompt('Receptionist email');
    if (!email) return;
    const password = window.prompt('Initial password');
    if (!password) return;
    try {
      await invokeStaffAdmin('create', {
        full_name: fullName.trim(),
        username: username.trim(),
        email: email.trim(),
        password,
        role: 'receptionist'
      });
      await onRefresh();
    } catch (actionError) {
      window.alert(actionError.message || 'Could not create receptionist.');
    }
  }
  async function resetPassword(member) {
    const password = window.prompt(`New password for ${member.full_name || member.username}`);
    if (!password) return;
    try {
      await invokeStaffAdmin('reset_password', { employee_id: member.id, password });
      await onRefresh();
    } catch (actionError) {
      window.alert(actionError.message || 'Could not reset password.');
    }
  }
  async function toggleActive(member) {
    if (!window.confirm(`${member.is_active ? 'Deactivate' : 'Activate'} ${member.full_name || member.username}?`)) return;
    try {
      await invokeStaffAdmin(member.is_active ? 'deactivate' : 'activate', { employee_id: member.id });
      await onRefresh();
    } catch (actionError) {
      window.alert(actionError.message || 'Could not update account status.');
    }
  }
  return <>
    <Heading kicker="TEAM ACCESS" title="Staff management" sub="Employee records and account administration use Supabase." action={manager?<button className="primary" type="button" onClick={createReceptionist}><UserPlus size={16}/> Add receptionist</button>:null}/>
    {loading&&<div className="notice">Loading staff records...</div>}
    {error&&<div className="notice" role="alert">{error}</div>}
    <Card className="tablecard">
      <div className="tabletitle"><div><h3>Team members <span>{loading?'…':error?'—':staffMembers.length}</span></h3><p>Live employee profiles and account status</p></div></div>
      <div className="tablewrap"><table><thead><tr><th>TEAM MEMBER</th><th>USERNAME</th><th>ROLE</th><th>EMAIL</th><th>STATUS</th>{manager&&<th>ACTIONS</th>}</tr></thead><tbody>{staffMembers.map(member=><tr key={member.id}><td><div className="staffcell"><Avatar text={initials(member.full_name)}/><b>{member.full_name||'Unnamed employee'}</b></div></td><td>{member.username||'—'}</td><td>{member.role||'—'}</td><td>{member.email||'—'}</td><td><Pill>{member.is_active?'Active':'Inactive'}</Pill></td>{manager&&member.role==='receptionist'&&<td><button type="button" className="outline" onClick={()=>resetPassword(member)}>Reset password</button>{' '}<button type="button" className="outline" onClick={()=>toggleActive(member)}>{member.is_active?'Deactivate':'Activate'}</button></td>}{manager&&member.role!=='receptionist'&&<td>—</td>}</tr>)}</tbody></table>{!loading&&!error&&!staffMembers.length&&<Empty text="No employee records were found."/>}</div>
    </Card>
    <div className="notice"><ShieldCheck size={17}/> Account creation and changes are performed only through the canonical staff-admin Edge Function. Receptionists cannot manage staff credentials.</div>
  </>;
}function SettingsPage({settings,setSettings,toast,onReset,onExport,onImport,onSave,loading,error,saving,metaIntegrations,metaIntegrationsLoading,metaIntegrationsError,connectMetaChannel,disconnectMetaChannel}){const[s,setS]=useState(settings);useEffect(()=>setS(settings),[settings]);const toggleLang=l=>setS(v=>({...v,languages:v.languages.includes(l)?v.languages.filter(x=>x!==l):[...v.languages,l]}));return <><Heading kicker="WORKSPACE CONFIGURATION" title="Settings" sub="Configure hotel profile, guest policies and concierge preferences."/>{loading&&<div className="notice">Loading hotel settings...</div>}{error&&<div className="notice" role="alert">{error}</div>}<form onSubmit={async e=>{e.preventDefault();try{await onSave(s);setSettings(s);toast('Hotel settings saved to Supabase.')}catch(saveError){toast(saveError.message||'Unable to save hotel settings.')}}}><div className="settingsgrid"><Card><div className="settinghead"><Building2/><div><h3>Hotel profile</h3><p>Basic hotel contact details</p></div></div><div className="formgrid"><Field label="Hotel name"><input value={s.hotelName} onChange={e=>setS({...s,hotelName:e.target.value})}/></Field><Field label="Address"><input value={s.address} onChange={e=>setS({...s,address:e.target.value})}/></Field><Field label="Phone"><input value={s.phone} onChange={e=>setS({...s,phone:e.target.value})}/></Field><Field label="Email"><input type="email" value={s.email} onChange={e=>setS({...s,email:e.target.value})}/></Field></div></Card><Card><div className="settinghead"><Clock3/><div><h3>Guest policies</h3><p>Default check-in and check-out times</p></div></div><div className="formgrid"><Field label="Check-in time"><input type="time" value={s.checkIn} onChange={e=>setS({...s,checkIn:e.target.value})}/></Field><Field label="Check-out time"><input type="time" value={s.checkOut} onChange={e=>setS({...s,checkOut:e.target.value})}/></Field><Field label="Timezone"><select value={s.timezone} onChange={e=>setS({...s,timezone:e.target.value})}><option>Africa/Kigali</option><option>UTC</option></select></Field><Field label="Currency"><select value={s.currency} onChange={e=>setS({...s,currency:e.target.value})}><option>RWF</option><option>USD</option><option>EUR</option></select></Field></div></Card><Card><div className="settinghead"><Languages/><div><h3>Languages</h3><p>Languages planned for automatic detection and replies</p></div></div><div className="checklist">{['English','Kinyarwanda','French'].map(l=><label key={l}><input type="checkbox" checked={s.languages.includes(l)} onChange={()=>toggleLang(l)}/>{l}</label>)}</div><Field label="Default language"><select value={s.defaultLanguage} onChange={e=>setS({...s,defaultLanguage:e.target.value})}><option value="en">English</option><option value="fr">French</option><option value="rw">Kinyarwanda</option></select></Field><p className="muted">Language detection is not connected to a live AI service in this demo.</p></Card><Card><div className="settinghead"><SlidersHorizontal/><div><h3>Concierge behaviour</h3><p>Demo toggles for future integration rules</p></div></div><label className="switchrow"><span><b>Staff handover</b><small>Flag uncertain requests for reception review</small></span><input type="checkbox" checked={s.handover} onChange={e=>setS({...s,handover:e.target.checked})}/></label><label className="switchrow"><span><b>Automatic replies</b><small>Demo preference only; no messages are sent</small></span><input type="checkbox" checked={s.autoReply} onChange={e=>setS({...s,autoReply:e.target.checked})}/></label><label className="switchrow"><span><b>Notifications</b><small>Hotel notification preference</small></span><input type="checkbox" checked={s.notifications} onChange={e=>setS({...s,notifications:e.target.checked})}/></label></Card><Card><div className="settinghead"><ShieldCheck/><div><h3>Integrations & data</h3><p>Connection status and demo data controls</p></div></div><div className="integrationline"><span><MessageCircle/> WhatsApp Business</span><Pill>Not connected</Pill></div><div className="integrationline"><span><CalendarDays/> Hotel PMS / booking system</span><Pill>Not connected</Pill></div><div className="integrationline"><span><Bot/> AI language model</span><Pill>Not connected</Pill></div><p className="muted">Bookings, room categories and Knowledge Base demo records remain in this browser; hotel settings are stored in Supabase.</p></Card><Card><div className="settinghead"><Save/><div><h3>Demo data tools</h3><p>Export, import or reset local sample records</p></div></div><div className="actionstack"><button type="button" className="outline" onClick={onExport}><Download size={15}/> Export local demo records (JSON)</button><label className="outline filebutton"><Upload size={15}/> Import local demo records (JSON)<input type="file" accept="application/json" onChange={onImport}/></label><button type="button" className="outline dangertext" onClick={onReset}><RotateCcw size={15}/> Reset local demo records</button></div></Card></div><div className="settingssave"><span className="muted">Settings are stored in Supabase.</span><button className="primary" type="submit" disabled={saving||loading}><Save size={15}/> {saving?'Saving...':'Save settings'}</button></div></form></>}
function ProductionSettingsPage({settings,setSettings,toast,onSave,loading,error,saving}) {
  const [values,setValues]=useState(settings);
  useEffect(()=>setValues(settings),[settings]);
  const toggleLanguage=language=>{
    setValues(current=>({
      ...current,
      languages:current.languages.includes(language)
        ? current.languages.filter(value=>value!==language)
        : [...current.languages,language]
    }));
  };
  return (
    <>
      <Heading kicker="WORKSPACE CONFIGURATION" title="Settings" sub="Configure the hotel's production settings stored in Supabase."/>
      {loading&&<div className="notice">Loading hotel settings...</div>}
      {error&&<div className="notice" role="alert">{error}</div>}
      <form onSubmit={async event=>{
        event.preventDefault();
        try {
          await onSave(values);
          setSettings(values);
          toast('Hotel settings saved to Supabase.');
        } catch(saveError) {
          toast(saveError.message||'Unable to save hotel settings.');
        }
      }}>
        <div className="settingsgrid">
          <Card>
            <div className="settinghead"><Building2/><div><h3>Hotel profile</h3><p>Basic hotel contact details</p></div></div>
            <div className="formgrid">
              <Field label="Hotel name"><input value={values.hotelName} onChange={event=>setValues({...values,hotelName:event.target.value})}/></Field>
              <Field label="Address"><input value={values.address} onChange={event=>setValues({...values,address:event.target.value})}/></Field>
              <Field label="Phone"><input value={values.phone} onChange={event=>setValues({...values,phone:event.target.value})}/></Field>
              <Field label="Email"><input type="email" value={values.email} onChange={event=>setValues({...values,email:event.target.value})}/></Field>
            </div>
          </Card>
          <Card>
            <div className="settinghead"><Clock3/><div><h3>Guest policies</h3><p>Check-in, check-out and reporting preferences</p></div></div>
            <div className="formgrid">
              <Field label="Check-in time"><input type="time" value={values.checkIn} onChange={event=>setValues({...values,checkIn:event.target.value})}/></Field>
              <Field label="Check-out time"><input type="time" value={values.checkOut} onChange={event=>setValues({...values,checkOut:event.target.value})}/></Field>
              <Field label="Timezone"><select value={values.timezone} onChange={event=>setValues({...values,timezone:event.target.value})}><option>Africa/Kigali</option><option>UTC</option></select></Field>
              <Field label="Currency"><select value={values.currency} onChange={event=>setValues({...values,currency:event.target.value})}><option>RWF</option><option>USD</option><option>EUR</option></select></Field>
            </div>
          </Card>
          <Card>
            <div className="settinghead"><Languages/><div><h3>Languages</h3><p>Supported guest languages</p></div></div>
            <div className="checklist">{['English','Kinyarwanda','French'].map(language=><label key={language}><input type="checkbox" checked={values.languages.includes(language)} onChange={()=>toggleLanguage(language)}/>{language}</label>)}</div>
            <Field label="Default language"><select value={values.defaultLanguage} onChange={event=>setValues({...values,defaultLanguage:event.target.value})}><option value="en">English</option><option value="fr">French</option><option value="rw">Kinyarwanda</option></select></Field>
          </Card>
          <Card>
            <div className="settinghead"><SlidersHorizontal/><div><h3>Concierge behaviour</h3><p>Server-enforced operational preferences</p></div></div>
            <label className="switchrow"><span><b>Staff handover</b><small>Allow staff to take over uncertain requests</small></span><input type="checkbox" checked={values.handover} onChange={event=>setValues({...values,handover:event.target.checked})}/></label>
            <label className="switchrow"><span><b>Automatic replies</b><small>Only enabled after a real AI provider is configured</small></span><input type="checkbox" checked={values.autoReply} onChange={event=>setValues({...values,autoReply:event.target.checked})}/></label>
            <label className="switchrow"><span><b>Notifications</b><small>Hotel notification preference</small></span><input type="checkbox" checked={values.notifications} onChange={event=>setValues({...values,notifications:event.target.checked})}/></label>
          </Card>
        </div>
        <div className="settingssave"><span className="muted">Settings are stored in Supabase.</span><button className="primary" type="submit" disabled={saving||loading}><Save size={15}/> {saving?'Saving...':'Save settings'}</button></div>
      </form>
    </>
  );
}
function Dashboard({employee,onSignOut}){const[page,setPage]=useState('Overview'),[mobile,setMobile]=useState(false),[modal,setModal]=useState(''),[toast,setToast]=useState(''),[editing,setEditing]=useState(null);const[bookings,setBookings]=useState([]),[rooms,setRooms]=useState([]),[kb,setKb]=useState([]),[settings,setSettings]=useState(defaultSettings);const[form,setForm]=useState({guest:'',email:'',phone:'',checkIn:'',checkOut:'',room:'',guests:1,status:'pending',source:'dashboard',notes:''});const[article,setArticle]=useState({title:'',category:'General',body:'',published:false});const[roomForm,setRoomForm]=useState({name:'',room_number:'',room_type:'',capacity:2,description:'',rate:'',currency:'RWF',active:true});
const [conversations, setConversations] = useState([]);
const [conversationsLoading, setConversationsLoading] = useState(true);
const [conversationsError, setConversationsError] = useState('');
const [activeConversation, setActiveConversation] = useState(null);
const [conversationMessages, setConversationMessages] = useState([]);
const [messagesLoading, setMessagesLoading] = useState(false);
const [messagesError, setMessagesError] = useState('');
const [guests, setGuests] = useState([]);
const [guestsLoading, setGuestsLoading] = useState(true);
const [guestsError, setGuestsError] = useState('');
const [hotelSettings, setHotelSettings] = useState(null);
const [settingsLoading, setSettingsLoading] = useState(true);
const [settingsError, setSettingsError] = useState('');
const [settingsSaving, setSettingsSaving] = useState(false);
const [staffMembers, setStaffMembers] = useState([]);
const [staffLoading, setStaffLoading] = useState(true);
const [staffError, setStaffError] = useState('');
const [metaIntegrations, setMetaIntegrations] = useState([]);
const [metaIntegrationsLoading, setMetaIntegrationsLoading] = useState(true);
const [metaIntegrationsError, setMetaIntegrationsError] = useState('');
const [analytics, setAnalytics] = useState(null);
const [analyticsLoading, setAnalyticsLoading] = useState(true);
const [analyticsError, setAnalyticsError] = useState('');
const chats=conversations.map(conversation=>({
  id:conversation.id,
  name:conversation.guests?.full_name||'Guest',
  initials:initials(conversation.guests?.full_name||'Guest'),
  lang:conversation.guests?.preferred_language||'en',
  time:conversation.last_message_at?new Date(conversation.last_message_at).toLocaleString():'No messages yet',
  status:conversation.status==='resolved'?'Resolved':conversation.staff_takeover?'Human handover':conversation.ai_enabled?'AI handling':'Needs reply',
  assignee:conversation.assigned_to===employee?.id?employee?.full_name:'Unassigned',
  preview:conversation.channel||'Conversation'
}));
useEffect(()=>{if(toast){let t=setTimeout(()=>setToast(''),2800);return()=>clearTimeout(t)}},[toast]);
useEffect(() => {
  loadConversations();
  loadGuests();
  loadHotelSettings();
  loadStaffMembers();
  loadAnalytics();
  loadMetaIntegrations();
  loadBookings();
  loadRooms();
  loadKnowledgeBase();
}, []);
useEffect(() => {
  if (page === 'Analytics' && !analyticsLoading) loadAnalytics();
}, [page]);
useEffect(() => {
  if (!activeConversation) {
    setConversationMessages([]);
    return;
  }

  loadConversationMessages(activeConversation.id)
    .catch(error => setMessagesError(error.message || 'Could not load messages.'));
}, [activeConversation?.id]);
function openModal(type, item = null) {
  setEditing(item);
  if (type === 'booking') {
    setForm(item ? { ...item } : {
      guest:'',
      email:'',
      phone:'',
      checkIn:'',
      checkOut:'',
      room:rooms[0]?.room_type || rooms[0]?.name || '',
      guests:1,
      status:'pending',
      source:'dashboard',
      notes:''
    });
  }
  if (type === 'knowledge') {
    setArticle(item ? { ...item } : {
      title:'',
      category:'General',
      body:'',
      published:false
    });
  }
  if (type === 'room') {
    setRoomForm(item ? {
      name:item.room_number || '',
      room_number:item.room_number || '',
      room_type:item.room_type || item.name || '',
      capacity:item.capacity || 2,
      description:item.description || '',
      rate:item.rate || '',
      currency:item.currency || settings.currency || 'RWF',
      active:item.active !== false
    } : {
      name:'',
      room_number:'',
      room_type:'',
      capacity:2,
      description:'',
      rate:'',
      currency:'RWF',
      active:true
    });
  }
  setModal(type);
}
async function loadBookings() {
  const { data, error } = await supabase
    .from('bookings')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    setToast(error.message || 'Could not load bookings.');
    return;
  }
  const guestIds = [...new Set((data || []).map(row => row.guest_id).filter(Boolean))];
  let guestsById = new Map();
  if (guestIds.length) {
    const { data: guestRows } = await supabase
      .from('guests')
      .select('id, full_name, email, phone')
      .in('id', guestIds);
    guestsById = new Map((guestRows || []).map(guest => [guest.id, guest]));
  }
  setBookings((data || []).map(row => ({
    ...row,
    db_id: row.id,
    id: row.booking_reference || row.reference || row.id,
    guest: guestsById.get(row.guest_id)?.full_name || row.guest_name || 'Guest',
    email: guestsById.get(row.guest_id)?.email || row.email || '',
    phone: guestsById.get(row.guest_id)?.phone || row.phone || '',
    checkIn: row.check_in?.slice(0, 10) || '',
    checkOut: row.check_out?.slice(0, 10) || '',
    room: row.requested_room_type || 'To be confirmed',
    guests: row.number_of_guests || row.guests || 1,
    status: row.status || 'pending',
    source: row.source || 'dashboard'
  })));
}
async function loadRooms() {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .order('room_number', { ascending: true });
  if (error) {
    setToast(error.message || 'Could not load rooms.');
    return;
  }
  setRooms((data || []).map(row => ({
    ...row,
    id: row.id,
    name: row.room_number ? `${row.room_number} - ${row.room_type || 'Room'}` : row.name || 'Room',
    room_number: row.room_number,
    room_type: row.room_type,
    currency: row.currency,
    capacity: row.max_occupancy || row.capacity || 1,
    description: row.description || '',
    rate: row.price_per_night || row.rate || '',
    active: row.is_active !== false
  })));
}
async function loadKnowledgeBase() {
  const { data, error } = await supabase
    .from('knowledge_base')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    setToast(error.message || 'Could not load Knowledge Base articles.');
    return;
  }
  setKb((data || []).map(row => ({
    ...row,
    id: row.id,
    title: row.title || 'Untitled',
    category: row.category || 'General',
    body: row.content || row.body || '',
    published: row.is_published === true || row.published === true
  })));
}
async function loadConversations() {
  setConversationsLoading(true);
  setConversationsError('');

  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .order('last_message_at', { ascending: false, nullsFirst: false });

  if (error) {
    console.error('Error loading conversations:', error);
    setConversationsError(error.message);
    setConversationsLoading(false);
    return;
  }

  const guestIds = [...new Set((data || []).map(item => item.guest_id).filter(Boolean))];
  let guestRecords = [];

  if (guestIds.length) {
    const { data: guestData, error: guestError } = await supabase
      .from('guests')
      .select('id, full_name, email, phone, preferred_language')
      .in('id', guestIds);

    if (guestError) {
      console.error('Error loading conversation guests:', guestError);
      setConversationsError(guestError.message);
      setConversationsLoading(false);
      return;
    }

    guestRecords = guestData || [];
  }

  const guestsById = new Map(guestRecords.map(guest => [guest.id, guest]));
  const loadedConversations = (data || []).map(conversation => ({
    ...conversation,
    guests: guestsById.get(conversation.guest_id) || null
  }));

  setConversations(loadedConversations);
  setActiveConversation(previous =>
    loadedConversations.find(conversation => conversation.id === previous?.id) ||
    loadedConversations[0] ||
    null
  );
  setConversationsLoading(false);
}
async function loadConversationMessages(conversationId) {
  setMessagesLoading(true);
  setMessagesError('');

  await supabase
    .from('conversations')
    .update({ unread_count: 0, updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('Error loading messages:', error);
    setMessagesLoading(false);
    setMessagesError(error.message);
    throw error;
  }

  setConversationMessages(data || []);
  setMessagesLoading(false);
}
async function refreshInbox() {
  await loadConversations();
  if (activeConversation?.id) {
    await loadConversationMessages(activeConversation.id);
  }
}
async function sendStaffMessage(conversationId, content) {
  if (!content?.trim()) {
    throw new Error('Message cannot be empty.');
  }
  const { data, error } = await supabase.functions.invoke('meta-send', {
    body: { conversationId, content: content.trim() }
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.error || 'Meta rejected the outgoing message.');

  await loadConversationMessages(conversationId);
  await loadConversations();
  await loadAnalytics();
  return data;
}
async function updateConversationStatus(conversationId, status) {
  if (!['open', 'pending', 'resolved'].includes(status)) {
    throw new Error('Invalid conversation status.');
  }

  const { error } = await supabase
    .from('conversations')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  if (error) throw error;
  await loadConversations();
  await loadAnalytics();
}
async function updateConversationControls(conversationId, updates) {
  const allowedFields = ['ai_enabled', 'staff_takeover'];
  const entries = Object.entries(updates);

  if (!entries.length || entries.some(([key, value]) =>
    !allowedFields.includes(key) || typeof value !== 'boolean'
  )) {
    throw new Error('Invalid conversation control update.');
  }

  const handlingUpdates = {};
  if (Object.prototype.hasOwnProperty.call(updates, 'staff_takeover')) {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    const { data: employeeRecord, error: employeeError } = await supabase
      .from('employees')
      .select('id')
      .eq('user_id', authData.user?.id)
      .maybeSingle();
    if (employeeError) throw employeeError;
    if (!employeeRecord) throw new Error('Authenticated employee not found.');

    handlingUpdates.staff_takeover = updates.staff_takeover;
    handlingUpdates.handling_state = updates.staff_takeover ? 'staff_handled' : 'ai_handled';
    handlingUpdates.staff_takeover_at = updates.staff_takeover ? new Date().toISOString() : null;
    handlingUpdates.staff_taken_over_by = updates.staff_takeover ? employeeRecord.id : null;
  }
  if (Object.prototype.hasOwnProperty.call(updates, 'ai_enabled')) {
    handlingUpdates.ai_enabled = updates.ai_enabled;
  }

  const { error } = await supabase
    .from('conversations')
    .update({
      ...handlingUpdates,
      updated_at: new Date().toISOString()
    })
    .eq('id', conversationId);

  if (error) throw error;
  await loadConversations();
  await loadAnalytics();
}
async function assignConversationToMe(conversationId, shouldAssign) {
  let assignedTo = null;

  if (shouldAssign) {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!authData.user) throw new Error('Authenticated employee not found.');

    const { data: employeeRecord, error: employeeError } = await supabase
      .from('employees')
      .select('id')
      .eq('user_id', authData.user.id)
      .maybeSingle();

    if (employeeError) throw employeeError;
    if (!employeeRecord) throw new Error('Authenticated employee not found.');
    assignedTo = employeeRecord.id;
  }

  const { error } = await supabase
    .from('conversations')
    .update({
      assigned_to: assignedTo,
      updated_at: new Date().toISOString()
    })
    .eq('id', conversationId);

  if (error) throw error;
  await loadConversations();
  await loadAnalytics();
}
async function loadGuests() {
  setGuestsLoading(true);
  setGuestsError('');

  const { data, error } = await supabase
    .from('guests')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    setGuestsError(error.message);
    setGuestsLoading(false);
    return;
  }

  setGuests(data || []);
  setGuestsLoading(false);
}
async function loadHotelSettings() {
  setSettingsLoading(true);
  setSettingsError('');

  const { data, error } = await supabase
    .from('hotel_settings')
    .select('*')
    .eq('singleton', true)
    .maybeSingle();

  if (error) {
    console.error('Error loading hotel settings:', error);
    setSettingsError(error.message);
    setSettingsLoading(false);
    return;
  }

  setHotelSettings(data);
  if (data) {
    const bookingPolicies = data.booking_policies || {};
    const aiPreferences = data.ai_preferences || {};
    const notificationPreferences = data.notification_preferences || {};
    const generalSettings = data.general_settings || {};
    const languageNames = { en: 'English', fr: 'French', rw: 'Kinyarwanda' };

    setSettings({
      ...defaultSettings,
      hotelName: data.hotel_name || defaultSettings.hotelName,
      timezone: data.timezone || defaultSettings.timezone,
      currency: data.currency || defaultSettings.currency,
      languages: (data.supported_languages || defaultSettings.languages)
        .map(language => languageNames[language] || language),
      defaultLanguage: ({ English: 'en', French: 'fr', Kinyarwanda: 'rw' })[data.default_language] || data.default_language || defaultSettings.defaultLanguage,
      address: generalSettings.address ?? defaultSettings.address,
      phone: generalSettings.phone ?? defaultSettings.phone,
      email: generalSettings.email ?? defaultSettings.email,
      checkIn: bookingPolicies.check_in ?? bookingPolicies.checkIn ?? bookingPolicies.check_in_time ?? defaultSettings.checkIn,
      checkOut: bookingPolicies.check_out ?? bookingPolicies.checkOut ?? bookingPolicies.check_out_time ?? defaultSettings.checkOut,
      handover: aiPreferences.handover ?? aiPreferences.staff_handover ?? defaultSettings.handover,
      autoReply: aiPreferences.autoReply ?? aiPreferences.automatic_replies ?? defaultSettings.autoReply,
      notifications: notificationPreferences.notifications ?? defaultSettings.notifications,
    });
  }

  setSettingsLoading(false);
}
async function loadStaffMembers() {
  setStaffLoading(true);
  setStaffError('');

  const { data, error } = await supabase
    .from('employees')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error loading staff:', error);
    setStaffError(error.message);
    setStaffLoading(false);
    return;
  }

  setStaffMembers(data || []);
  setStaffLoading(false);
}
async function loadMetaIntegrations() {
  setMetaIntegrationsLoading(true);
  setMetaIntegrationsError('');
  const { data, error } = await supabase
    .from('meta_integrations')
    .select('channel, account_name, account_id, business_id, page_id, phone_number_id, waba_id, instagram_account_id, connection_status, token_expires_at, last_webhook_at, last_outgoing_at, last_error, updated_at')
    .order('channel', { ascending: true });
  if (error) {
    setMetaIntegrationsError(error.message);
  } else {
    setMetaIntegrations(data || []);
  }
  setMetaIntegrationsLoading(false);
}
async function connectMetaChannel(channel) {
  setMetaIntegrationsError('');
  const { data, error } = await supabase.functions.invoke('meta-oauth-start', {
    body: { channel }
  });
  if (error) throw error;
  if (!data?.authorizationUrl) throw new Error(data?.error || 'Could not start Meta authorization.');
  window.location.assign(data.authorizationUrl);
}
async function disconnectMetaChannel(channel) {
  setMetaIntegrationsError('');
  const { data, error } = await supabase.functions.invoke('meta-disconnect', {
    body: { channel }
  });
  if (error) throw error;
  if (!data?.success) throw new Error(data?.error || 'Could not disconnect the channel.');
  await loadMetaIntegrations();
}
async function loadAllTableRows(table) {
  const rows = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;

    const pageRows = data || [];
    rows.push(...pageRows);
    if (pageRows.length < pageSize) return rows;
  }
}
async function loadAnalytics() {
  setAnalyticsLoading(true);
  setAnalyticsError('');
  setAnalytics(null);

  try {
    const [
      bookings,
      rooms,
      services,
      payments,
      conversations,
      messages,
      employees
    ] = await Promise.all([
      loadAllTableRows('bookings'),
      loadAllTableRows('rooms'),
      loadAllTableRows('services'),
      loadAllTableRows('payments'),
      loadAllTableRows('conversations'),
      loadAllTableRows('messages'),
      loadAllTableRows('employees')
    ]);

    setAnalytics({
      bookings,
      rooms,
      services,
      payments,
      conversations,
      messages,
      employees
    });
  } catch (error) {
    console.error('Error loading analytics:', error);
    setAnalyticsError(error.message || 'Unable to load analytics.');
  } finally {
    setAnalyticsLoading(false);
  }
}
async function saveHotelSettings(nextSettings) {
  setSettingsSaving(true);
  setSettingsError('');

  try {
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!authData.user) throw new Error('Authenticated employee not found.');

    const { data: employeeRecord, error: employeeError } = await supabase
      .from('employees')
      .select('id')
      .eq('user_id', authData.user.id)
      .maybeSingle();

    if (employeeError) throw employeeError;
    if (!employeeRecord) throw new Error('Authenticated employee not found.');

    const existing = hotelSettings || {};
    const generalSettings = existing.general_settings || {};
    const bookingPolicies = existing.booking_policies || {};
    const aiPreferences = existing.ai_preferences || {};
    const notificationPreferences = existing.notification_preferences || {};
    const languageCodes = {
      English: 'en',
      French: 'fr',
      Kinyarwanda: 'rw'
    };

    const settingsData = {
      singleton: true,
      hotel_name: nextSettings.hotelName,
      timezone: nextSettings.timezone,
      currency: nextSettings.currency,
      default_language: nextSettings.defaultLanguage || existing.default_language || 'en',
      supported_languages: nextSettings.languages.map(language => languageCodes[language] || language),
      booking_policies: {
        ...bookingPolicies,
        [Object.prototype.hasOwnProperty.call(bookingPolicies, 'check_in_time') ? 'check_in_time' : 'check_in']: nextSettings.checkIn,
        [Object.prototype.hasOwnProperty.call(bookingPolicies, 'check_out_time') ? 'check_out_time' : 'check_out']: nextSettings.checkOut
      },
      ai_preferences: {
        ...aiPreferences,
        [Object.prototype.hasOwnProperty.call(aiPreferences, 'staff_handover') ? 'staff_handover' : 'handover']: nextSettings.handover,
        [Object.prototype.hasOwnProperty.call(aiPreferences, 'automatic_replies') ? 'automatic_replies' : 'autoReply']: nextSettings.autoReply
      },
      notification_preferences: {
        ...notificationPreferences,
        notifications: nextSettings.notifications
      },
      general_settings: {
        ...generalSettings,
        address: nextSettings.address,
        phone: nextSettings.phone,
        email: nextSettings.email
      },
      created_by: existing.created_by || employeeRecord.id,
      updated_by: employeeRecord.id,
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('hotel_settings')
      .upsert(settingsData, { onConflict: 'singleton' })
      .select()
      .single();

    if (error) throw error;

    setHotelSettings(data);
    setSettings(nextSettings);
    return data;
  } catch (error) {
    console.error('Error saving hotel settings:', error);
    setSettingsError(error.message || 'Unable to save hotel settings.');
    throw error;
  } finally {
    setSettingsSaving(false);
  }
}
async function createGuestInDatabase(guest) {
  const { data, error } = await supabase
    .from('guests')
    .insert([{
      full_name: guest.full_name,
      email: guest.email || null,
      phone: guest.phone || null,
      preferred_language: guest.preferred_language || 'en',
      notes: guest.notes || null
    }])
    .select()
    .single();

  if (error) throw error;

  setGuests(previous => [data, ...previous]);
  return data;
}
async function updateGuestInDatabase(guestId, updates) {
  const { data, error } = await supabase
    .from('guests')
    .update({
      full_name: updates.full_name,
      email: updates.email || null,
      phone: updates.phone || null,
      preferred_language: updates.preferred_language || 'en',
      notes: updates.notes || null
    })
    .eq('id', guestId)
    .select()
    .single();

  if (error) throw error;

  setGuests(previous =>
    previous.map(guest => guest.id === guestId ? data : guest)
  );

  return data;
}
async function saveBookingGuest(booking) {
  const guestData = {
    full_name: booking.guest.trim(),
    email: booking.email.trim() || null,
    phone: booking.phone.trim() || null,
    preferred_language: 'en',
    notes: null
  };
  let existingGuest = booking.guest_id
    ? { id: booking.guest_id }
    : null;

  if (!existingGuest && guestData.email) {
    const { data, error } = await supabase
      .from('guests')
      .select('id')
      .eq('email', guestData.email)
      .maybeSingle();

    if (error) throw error;
    existingGuest = data;
  }

  if (!existingGuest && guestData.phone) {
    const { data, error } = await supabase
      .from('guests')
      .select('id')
      .eq('phone', guestData.phone)
      .maybeSingle();

    if (error) throw error;
    existingGuest = data;
  }

  if (existingGuest) {
    return updateGuestInDatabase(existingGuest.id, guestData);
  }

  return createGuestInDatabase(guestData);
}
async function submitBooking(e) {
  e.preventDefault();
  if (form.checkOut <= form.checkIn) {
    setToast('Check-out must be after check-in.');
    return;
  }

  try {
    const guest = await saveBookingGuest(form);
    const booking = {
      guest_id: guest.id,
      check_in: form.checkIn,
      check_out: form.checkOut,
      number_of_guests: Number(form.guests),
      requested_room_type: form.room,
      source: String(form.source || 'dashboard').toLowerCase(),
      status: String(form.status || 'pending').toLowerCase().replaceAll(' ', '_'),
      notes: form.notes || null
    };
    if (editing?.db_id) {
      const { error } = await supabase
        .from('bookings')
        .update(booking)
        .eq('id', editing.db_id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('bookings')
        .insert(booking);
      if (error) throw error;
    }
    await loadBookings();
    setModal('');
    setToast(editing?'Booking updated.':'Booking created.');
  } catch (error) {
    setToast(error.message || 'Could not save guest details.');
  }
}
async function submitKB(e) {
  e.preventDefault();
  try {
    if (employee?.role === 'manager') {
      const payload = {
        title: article.title,
        category: article.category,
        content: article.body,
        is_published: Boolean(article.published)
      };
      if (editing?.id) {
        const { error } = await supabase.from('knowledge_base').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('knowledge_base').insert(payload);
        if (error) throw error;
      }
      setToast(editing ? 'Knowledge article updated.' : 'Knowledge article added.');
    } else {
      const { error } = await supabase.from('knowledge_base_submissions').insert({
        title: article.title,
        category: article.category,
        content: article.body,
        status: 'pending',
        submitted_by: employee?.id
      });
      if (error) throw error;
      setToast('Knowledge change submitted for manager approval.');
    }
    await loadKnowledgeBase();
    setModal('');
  } catch (error) {
    setToast(error.message || 'Could not save Knowledge Base change.');
  }
}
async function submitRoom(e) {
  e.preventDefault();
  try {
    const payload = {
      room_number: roomForm.room_number || roomForm.name,
      room_type: roomForm.room_type || roomForm.name,
      description: roomForm.description,
      price_per_night: roomForm.rate === '' ? null : Number(roomForm.rate),
      currency: roomForm.currency || settings.currency || 'RWF',
      max_occupancy: Number(roomForm.capacity),
      is_active: Boolean(roomForm.active)
    };
    if (editing?.id) {
      const { error } = await supabase.from('rooms').update(payload).eq('id', editing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('rooms').insert(payload);
      if (error) throw error;
    }
    await loadRooms();
    setModal('');
    setToast(editing ? 'Room updated.' : 'Room added.');
  } catch (error) {
    setToast(error.message || 'Could not save room.');
  }
}

function reset() { setToast('Production reset actions are disabled.'); }
function exportData() { setToast('Use approved Supabase data exports.'); }
function importData() { setToast('Production imports are disabled.'); }
return <div className="app"><div className="backdrop"/><div className="shade"/><div className="layout"><aside className={'sidebar glass '+(mobile?'show':'')}><div className="sidebrand"><div className="brandmark">M</div><div><b>MADRAS</b><small>HOTEL & APARTMENTS</small></div><button className="closemobile" onClick={()=>setMobile(false)}><X/></button></div><small className="navcaption">WORKSPACE</small><nav>{NAV.map(([label,Icon])=><button key={label} className={'navlink '+(page===label?'active':'')} onClick={()=>{setPage(label);setMobile(false)}}><Icon size={17}/><span>{label}</span>{label==='Inbox'&&<em>{conversations.filter(c=>c.status==='open'||c.status==='pending').length}</em>}</button>)}</nav><div className="sidebottom"><small className="navcaption">HOTEL STATUS</small><div className="hotelstate"><i/><div><b>Demo workspace</b><small>Integrations disconnected</small></div></div><div className="profile"><Avatar text={initials(employee?.full_name)}/><div><b>{employee?.full_name||'Staff'}</b><small>{employee?.role||'Employee'}</small></div><MoreHorizontal/></div></div></aside><main><Header page={page} onMenu={()=>setMobile(true)} settings={settings} employee={employee} onSignOut={onSignOut}/><div className="content">{page==='Overview'?<Overview analytics={analytics} analyticsLoading={analyticsLoading} analyticsError={analyticsError} chats={chats} conversationsLoading={conversationsLoading} conversationsError={conversationsError} setPage={setPage} setModal={m=>openModal(m)} timezone={settings.timezone}/>:page==='Inbox'?<Inbox conversations={conversations} activeConversation={activeConversation} setActiveConversation={setActiveConversation} conversationMessages={conversationMessages} conversationsLoading={conversationsLoading} conversationsError={conversationsError} messagesLoading={messagesLoading} messagesError={messagesError} employee={employee} onRefresh={refreshInbox} onStatusChange={updateConversationStatus} onAssignmentChange={assignConversationToMe} onControlChange={updateConversationControls} onSendMessage={sendStaffMessage}/>:page==='Bookings'?<Bookings bookings={bookings} setBookings={setBookings} setModal={openModal} setEditing={setEditing} toast={setToast}/>:page==='Rooms'?<Rooms rooms={rooms} setRooms={setRooms} setModal={openModal} setEditing={setEditing} toast={setToast}/>:page==='Knowledge Base'?<><Knowledge items={kb} setItems={setKb} setModal={openModal} setEditing={setEditing} toast={setToast}/><PaymentVerification employee={employee}/></>:page==='Analytics'?<Analytics data={analytics} loading={analyticsLoading} error={analyticsError} timezone={settings.timezone} onRefresh={loadAnalytics}/>:page==='Staff'?<Staff staffMembers={staffMembers} loading={staffLoading} error={staffError} employee={employee} onRefresh={loadStaffMembers}/>:<><MetaIntegrationsCard integrations={metaIntegrations} loading={metaIntegrationsLoading} error={metaIntegrationsError} onConnect={async channel=>{try{await connectMetaChannel(channel)}catch(error){setMetaIntegrationsError(error.message)}}} onDisconnect={async channel=>{try{await disconnectMetaChannel(channel)}catch(error){setMetaIntegrationsError(error.message)}}}/><SettingsPage settings={settings} setSettings={setSettings} toast={setToast} onReset={reset} onExport={exportData} onImport={importData} onSave={saveHotelSettings} loading={settingsLoading} error={settingsError} saving={settingsSaving}/></>}</div><footer>© 2026 Madras Hotel & Apartments <span><i/> AI concierge · Some modules use local demo data</span></footer></main></div>
{modal==='booking'&&<Modal title={editing?'Edit booking':'Create booking'} kicker="RESERVATION" onClose={()=>setModal('')} onSubmit={submitBooking}><div className="formgrid"><Field label="Guest name"><input required value={form.guest} onChange={e=>setForm({...form,guest:e.target.value})}/></Field><Field label="Guest email"><input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></Field><Field label="Phone"><input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></Field><Field label="Requested room type"><select value={form.room} onChange={e=>setForm({...form,room:e.target.value})}>{rooms.map(room=><option key={room.id}>{room.room_type||room.name}</option>)}{!rooms.length&&<option>To be confirmed</option>}</select></Field><Field label="Check-in"><input type="date" required value={form.checkIn} onChange={e=>setForm({...form,checkIn:e.target.value})}/></Field><Field label="Check-out"><input type="date" required min={form.checkIn||undefined} value={form.checkOut} onChange={e=>setForm({...form,checkOut:e.target.value})}/></Field><Field label="Number of guests"><input type="number" min="1" max="20" required value={form.guests} onChange={e=>setForm({...form,guests:e.target.value})}/></Field><Field label="Source"><select value={form.source} onChange={e=>setForm({...form,source:e.target.value})}><option value="dashboard">Dashboard</option><option value="whatsapp">WhatsApp</option><option value="instagram">Instagram</option><option value="messenger">Facebook Messenger</option><option value="phone">Phone</option><option value="email">Email</option><option value="walk_in">Walk-in</option><option value="booking_com">Booking.com</option></select></Field><Field label="Status"><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option value="pending">Pending</option><option value="held">Held</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option></select></Field></div><Field label="Staff notes"><textarea rows="3" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></Field>{guestsLoading&&<p className="formnote">Loading guest records...</p>}{guestsError&&<p className="formnote" role="alert">{guestsError}</p>}<p className="formnote">This booking is stored in Supabase. Confirmation is subject to payment and availability rules.</p></Modal>}
{modal==='knowledge'&&<Modal title={editing?'Edit knowledge article':'Add hotel information'} kicker="AI KNOWLEDGE BASE" onClose={()=>setModal('')} onSubmit={submitKB}><Field label="Article title"><input required value={article.title} onChange={e=>setArticle({...article,title:e.target.value})}/></Field><Field label="Category"><select value={article.category} onChange={e=>setArticle({...article,category:e.target.value})}>{['General','Hotel policies','Facilities','Location','Transport','Dining','Payments','Accessibility'].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Approved information"><textarea required rows="5" value={article.body} onChange={e=>setArticle({...article,body:e.target.value})}/></Field><label className="checkline"><input type="checkbox" checked={article.published} onChange={e=>setArticle({...article,published:e.target.checked})}/> Publish this article</label><p className="formnote">Only add details confirmed by hotel management. Do not add unverified prices or room availability.</p></Modal>}
{modal==='room'&&<Modal title={editing?'Edit physical room':'Add physical room'} kicker="ROOM INVENTORY" onClose={()=>setModal('')} onSubmit={submitRoom}><div className="formgrid"><Field label="Room number"><input required value={roomForm.room_number} onChange={e=>setRoomForm({...roomForm,room_number:e.target.value,name:e.target.value})}/></Field><Field label="Room type"><input required value={roomForm.room_type} onChange={e=>setRoomForm({...roomForm,room_type:e.target.value})}/></Field><Field label="Maximum occupancy"><input type="number" min="1" max="30" required value={roomForm.capacity} onChange={e=>setRoomForm({...roomForm,capacity:e.target.value})}/></Field><Field label="Nightly price"><input type="number" min="0" value={roomForm.rate} onChange={e=>setRoomForm({...roomForm,rate:e.target.value})}/></Field><Field label="Currency"><input value={roomForm.currency} onChange={e=>setRoomForm({...roomForm,currency:e.target.value})}/></Field></div><Field label="Description"><textarea rows="3" value={roomForm.description} onChange={e=>setRoomForm({...roomForm,description:e.target.value})}/></Field><label className="checkline"><input type="checkbox" checked={roomForm.active} onChange={e=>setRoomForm({...roomForm,active:e.target.checked})}/> Active room</label><p className="formnote">Room records are stored in Supabase. Deactivation preserves historical records.</p></Modal>}
{toast&&<div className="toast"><CheckCircle2 size={17}/>{toast}</div>}</div>}

export default function App({ employee, onSignOut }) {
  return <Dashboard employee={employee} onSignOut={onSignOut} />;
}
