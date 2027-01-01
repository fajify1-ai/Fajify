import { useBusinessLanguage } from './businessLanguage';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { platform, useResource } from '@faji/web-ui/client';
import { LocationPicker, type BusinessPlace } from '@faji/web-ui/location';
import type { MerchantRow } from '@faji/web-ui/types';
import { BranchLocation } from './BranchLocation';
import {parseVenueCapacity} from './registrationConnection';

type Branch = MerchantRow & {
  is_default?: boolean;
  location_required?: boolean;
  ticket_venue_capacity?: number|null;
};
type Props = { root: string; refresh: () => void };

function ContactEmailField({label,initial}:{label:string;initial?:string}) {
  const { tr } = useBusinessLanguage();
  const description=useId();
  const [error,setError]=useState('');
  return <><label>
    {label}
    <input type="email" name="contactEmail" required maxLength={254}
      pattern="[^\s@]+@[^\s@]+\.[^\s@]+" defaultValue={initial}
      aria-invalid={error ? true : undefined} aria-describedby={error ? description : undefined}
      onChange={()=>setError('')}
      onInvalid={event=>{
        event.preventDefault();
        const input=event.currentTarget;
        setError(input.validity.valueMissing?tr("Enter a contact email address."):tr("Enter a complete email address, such as name@example.com."));
        if(input.form?.querySelector(':invalid')===input)input.focus();
      }}
    />
  </label>
  {error&&<p id={description} role="alert">{error}</p>}</>;
}
export function BranchEditor({ root, refresh }: Props) {
  const { tr } = useBusinessLanguage();
  const [point, setPoint] = useState<BusinessPlace | null>(null),
    [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !point || pending) return;
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await platform(root + '/branches/located', { ...values, ...point, landmark: '' });
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("Branch could not be saved."));
      setBusy(false);
    }
  }
  return (
    <form className="branch-form" onSubmit={submit}>
      <h2>{tr("Add a location")}</h2>
      <p>
        {tr("Confirm the location of this branch. It will become active after location review.")}
      </p>
      <label>
        {tr("Branch name")}
        <input name="name" required minLength={2} maxLength={120} />
      </label>
      <ContactEmailField label={tr("Contact email")} />
      <LocationPicker
        translate={tr}
        address={point?.address}
        value={point}
        onPending={setPending}
        onConfirm={setPoint}
        lookup={(input) =>
          platform('business/onboarding/location-search', input)
        }
      />
      {error && <p role="alert">{error}</p>}
      <button
        type="submit"
        disabled={!point || pending || busy}
        className="branch-primary"
      >
        {busy ? tr("Submitting…") : tr("Create branch and submit location")}
      </button>
    </form>
  );
}

export function Branches({
  root,
  rows,
  manage,
  owner,
  ticketing,
  refresh,
  add,
}: {
  rows: Branch[];
  manage: boolean;
  owner: boolean;
  ticketing?: boolean;
  add: () => void;
} & Props) {
  const { tr, locale } = useBusinessLanguage();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const deleted = useResource<{id:string; name:string; restore_until:string; server_time:string}[]>(owner ? root + '/deleted-branches' : null);
  const [elapsed,setElapsed] = useState(0);
  useEffect(()=>{
    if(!deleted.data?.length)return;
    const start=Date.now();
    setElapsed(0);
    const tick=()=>setElapsed(Date.now()-start);
    const timer=setInterval(tick,1000);
    return ()=>clearInterval(timer);
  },[deleted.data]);
  async function restore(id:string){
    if(!owner || busy)return;
    setBusy(true);
    setError('');
    setNotice('');
    try{
      await platform(root+'/branches/'+id+'/restore',{});
      deleted.reload();
      refresh();
    }catch(e){
      setError(e instanceof Error?e.message:tr("Could not restore this branch."));
      deleted.reload();
    }finally{
      setBusy(false);
    }
  }
  const modal = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<Branch | null>(null);
  async function change(
    b: Branch,
    input: Record<string, unknown>,
    remove = false,
  ) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await platform(
        root + '/branches/' + b.id + (remove ? '/archive' : ''),
        input,
        remove ? 'POST' : 'PATCH',
      );
      if (remove) {modal.current?.close();deleted.reload();}
      setNotice(remove ? tr("Branch deleted.") : tr("Branch updated."));
      refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : tr("Could not update this branch."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="branch-list">
      {manage && (
        <button className="branch-primary" onClick={add}>
          {tr("+ Add a location")}
        </button>
      )}
      <div className="business-options">
        <dialog ref={modal} aria-labelledby="branch-delete-title"
          onCancel={event=>{if(busy)event.preventDefault()}}
          onClose={()=>{setTarget(null);setError('')}}>
          <h2 id="branch-delete-title">{tr("Delete {name}?", { name: target?.name ?? "" })}</h2>
          <p>{tr("This branch will go inactive immediately. Customers and staff will lose access to this branch. You can restore this branch from Manage Branches within 30 days.")}</p>
          {target && error && <p role="alert">{error}</p>}
          <button disabled={busy} onClick={()=>modal.current?.close()}>{tr("Cancel")}</button>
          <button className="danger" disabled={busy || !target || !owner || rows.length<2 || !rows.some(b=>b.id===target.id && b.is_default===false)}
            onClick={()=>target && void change(target,{confirmed:true},true)}>
            {busy?tr("Deleting…"):tr("Confirm deletion")}
          </button>
        </dialog>
      </div>
      {!target && error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!rows.some(b=>manage||b.active)&&<p role="status">{manage?tr("No branches yet. Add your first location."):tr("No active branches are assigned to you.")}</p>}
      {rows
        .filter((b) => manage || b.active)
        .map((b) => (
          <article key={b.id} className="v2-location-card">
            <h2>{b.name}</h2>
            <p>
              {b.is_default ? tr("Default branch") + " · " : ""}
              {b.location_required
                ? tr("Location review required")
                : b.active
                  ? tr("Active")
                  : tr("Inactive")}
            </p>
            {b.address && <p>{b.address}</p>}
            {manage && (
              <>
                <details>
                  <summary>{tr("Edit location")}</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const values=Object.fromEntries(new FormData(e.currentTarget));
                      if('ticketVenueCapacity' in values){
                        const capacity=parseVenueCapacity(String(values.ticketVenueCapacity));
                        if(capacity===null){setNotice('');setError(tr('Enter a venue capacity from 1 to 1,000,000.'));return;}
                        // An empty optional field clears the cap; other branches are untouched.
                        void change(b,{...values,ticketVenueCapacity:capacity??null});
                      }else void change(b,values);
                    }}
                  >
                    <label>
                      {tr("Branch display name")}
                      <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={120}
                        defaultValue={b.name}
                      />
                    </label>
                    <ContactEmailField label={tr("Branch contact email")} initial={b.contact_email} />
                    {(ticketing||b.ticket_venue_capacity!=null)&&<label>{tr("How many people fit")}<input name="ticketVenueCapacity" type="number" inputMode="numeric" min={1} max={1000000} step={1} defaultValue={b.ticket_venue_capacity??''}/></label>}
                    <button disabled={busy}>{tr("Save changes")}</button>
                  </form>
                </details>
                {b.location_required && (
                  <Review branch={root + '/branches/' + b.id} />
                )}
                <div className="branch-actions">
                  {!b.location_required && (
                    <button
                      disabled={busy}
                      onClick={() => change(b, { active: !b.active })}
                    >
                      {b.active ? tr("Deactivate") : tr("Activate")}
                    </button>
                  )}
                  {owner && rows.length > 1 && b.is_default === false && (
                    <button
                      className="branch-delete"
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setTarget(b);
                        modal.current?.showModal();
                      }}
                    >
                      {tr("Delete branch")}
                    </button>
                  )}
                </div>
              </>
            )}
          </article>
        ))}
      {owner && deleted.error && <p role="alert">{tr("Could not load deleted branches.") + " "} <button onClick={deleted.reload}>{tr("Try again")}</button></p>}
      {owner && deleted.data?.map(b=>{
        const remaining=Date.parse(b.restore_until)-Date.parse(b.server_time)-elapsed;
        if(remaining<=0 || rows.some(row=>row.id===b.id))return null;
        const days=Math.ceil(remaining/86400000);
        return <article key={b.id}>
          <h2>{b.name}</h2>
          <p>{tr("Inactive · {time} left to restore", { time: days === 1 ? tr("Less than a day") : tr("{count} days", { count: days }) })}</p>
          <p>{tr("Restore by")} <time dateTime={b.restore_until}>{new Date(b.restore_until).toLocaleString(locale)}</time>. {tr("Reassign staff after restoring.")}</p>
          <button className="branch-primary" disabled={busy} onClick={()=>void restore(b.id)}>{tr("Restore branch")}</button>
        </article>;
      })}
    </section>
  );
}
function Review({ branch }: { branch: string }) {
  const { tr } = useBusinessLanguage();
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{tr("Review location status")}</summary>
      {open && <BranchLocation branch={branch} />}
    </details>
  );
}
