'use strict';

function list(calendar,invoices,at){
  const text=value=>typeof value==='string'?value.replace(/[\x00-\x1f\x7f-\x9f]/g,'').trim().slice(0,200):'';
  const validId=id=>!!id && text(id)===id;
  const address=value=>text(typeof value==='string'?value.toLowerCase():'');
  const calendarError=()=>{throw Error('Could not read Google Calendar events. Check Calendar access and try again.');};
  const stripeError=()=>{throw Error('Could not read Stripe invoices. Check Stripe access and try again.');};
  if(calendar?.error || !Array.isArray(calendar?.items) ||
    (calendar.nextPageToken!==undefined && !text(calendar.nextPageToken))) calendarError();
  if(invoices?.error || !Array.isArray(invoices?.data) || typeof invoices.has_more!=='boolean' ||
    (invoices.object!=null && invoices.object!=='list')) stripeError();

  const events=[], bills=[];
  let complete=!calendar.nextPageToken && !invoices.has_more;
  for(const event of calendar.items){
    if(!['confirmed','tentative','cancelled'].includes(event?.status)) calendarError();
    if(event.status!=='confirmed') continue;
    const start=event.start;
    const timed=start?.dateTime!==undefined;
    const stamp=timed?start.dateTime:start?.date;
    // Keep the wall clock on the invitation, even across a UTC date boundary.
    const pattern=timed?/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/:/^\d{4}-\d\d-\d\d$/;
    if(!validId(event.id) || typeof stamp!=='string' || !pattern.test(stamp) ||
      !Number.isFinite(Date.parse(stamp)) || (timed && start.date!==undefined)) calendarError();
    const date=stamp.slice(0,10);
    if(new Date(date).toISOString().slice(0,10)!==date) calendarError();
    const emails=new Set();
    if(event.attendees!==undefined && !Array.isArray(event.attendees)) calendarError();
    for(const a of event.attendees || []){
      if(a?.self || a?.organizer || a?.resource) continue;
      const email=address(a?.email);
      if(!email) calendarError();
      emails.add(email);
    }
    events.push({id:event.id,title:text(event.summary),date,time:timed?stamp.slice(11,16):'',emails:[...emails]});
  }
  for(const bill of invoices.data){
    if(!['draft','open','paid','void','uncollectible'].includes(bill?.status) ||
      !text(bill.currency) || (bill.object!=null && bill.object!=='invoice')) stripeError();
    const page=bill.lines;
    if(page?.has_more===true) complete=false;
    if(bill.currency!=='usd' || !['draft','open','paid'].includes(bill.status)) continue;
    if(!validId(bill.id)) stripeError();
    if(page?.has_more!==false || !Array.isArray(page.data) || !page.data.length ||
      (page.total_count!=null && page.total_count!==page.data.length)) continue;
    const lines=new Map();
    for(const line of page.data){
      if(!validId(line?.id) || lines.has(line.id) || !Number.isSafeInteger(line.amount) || line.amount<0 ||
        (line.currency!=null && line.currency!=='usd') || (line.invoice!=null && line.invoice!==bill.id)) break;
      lines.set(line.id,{id:line.id,description:text(line.description),cents:line.amount});
    }
    if(lines.size!==page.data.length) continue;
    bills.push({id:bill.id,number:text(bill.number),customer:text(bill.customer_name),
      email:address(bill.customer_email),status:bill.status,lines:[...lines.values()]});
  }
  return {format:'3rd-eye-records/1',at,complete,events,invoices:bills};
}

function buildRecords(){
  const {graph}=require('./graphs.cjs');
  const g=graph('3rd Eye 15 | List records for a new promise');
  g.start();
  g.code('Start read',225,"const now=new Date(); return [{json:{at:now.toISOString(),until:new Date(now.getTime()+60*86400000).toISOString()}}];");
  g.http('Calendar events',450,"={{ 'https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&fields=nextPageToken,items(id,status,summary,start(date,dateTime),attendees(email,self,organizer,resource))&timeMin=' + encodeURIComponent($json.at) + '&timeMax=' + encodeURIComponent($json.until) }}",'googleCalendarOAuth2Api','',true);
  g.http('Stripe invoices',675,'https://api.stripe.com/v1/invoices?limit=100','header','',true);
  g.code('Records for the promise screen',900,list.toString()+"\nreturn [{json:list($('Calendar events').first().json,$input.first().json,$('Start read').first().json.at)}];");
  g.note('Instructions',-55,'This is GPT Astra speaking for anthony.\n\n## List available records\nConnect Google Calendar OAuth2 and Stripe Header Auth with read access to invoices. Run manually. If complete is false, some records may be missing.',720);
  return g.result();
}

module.exports={buildRecords,list};
