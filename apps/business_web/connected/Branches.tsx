import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { platform, useResource } from '@faji/web-ui/client';
import { LocationPicker, type Coordinates } from '@faji/web-ui/location';
import type { MerchantRow } from '@faji/web-ui/types';
import { BranchLocation } from './BranchLocation';

type Branch = MerchantRow & {
  is_default?: boolean;
  location_required?: boolean;
};
type Props = { root: string; refresh: () => void };

function ContactEmailField({label,initial}:{label:string;initial?:string}) {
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
        setError(input.validity.valueMissing?'Enter a contact email address.':'Enter a complete email address, such as name@example.com.');
        if(input.form?.querySelector(':invalid')===input)input.focus();
      }}
    />
  </label>
  {error&&<p id={description} role="alert">{error}</p>}</>;
}
export function BranchEditor({ root, refresh }: Props) {
  const [point, setPoint] = useState<Coordinates | null>(null),
    [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [address, setAddress] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !point || pending) return;
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await platform(root + '/branches/located', { ...values, ...point });
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Branch could not be saved.');
      setBusy(false);
    }
  }
  return (
    <form className="branch-form" onSubmit={submit}>
      <h2>New branch</h2>
      <p>
        Confirm the location of this branch. It will become active after
        location review.
      </p>
      <label>
        Branch name
        <input name="name" required minLength={2} maxLength={120} />
      </label>
      <ContactEmailField label="Contact email" />
      <label>
        Address
        <input
          name="address"
          required
          maxLength={1000}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </label>
      <div className="branch-fields">
        <label>
          City
          <input required name="city" maxLength={120} />
        </label>
        <label>
          LGA / Area
          <input required name="area" maxLength={120} />
        </label>
      </div>
      <label>
        Closest landmark
        <input name="landmark" maxLength={300} />
      </label>
      <LocationPicker
        address={address}
        value={point}
        onPending={setPending}
        onChange={setPoint}
        onAddress={setAddress}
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
        {busy ? 'Submitting…' : 'Create branch and submit location'}
      </button>
    </form>
  );
}

export function Branches({
  root,
  rows,
  manage,
  owner,
  refresh,
  add,
}: {
  rows: Branch[];
  manage: boolean;
  owner: boolean;
  add: () => void;
} & Props) {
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
      setError(e instanceof Error?e.message:'Could not restore this branch.');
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
      setNotice(remove ? 'Branch deleted.' : 'Branch updated.');
      refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not update this branch.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="branch-list">
      {manage && (
        <button className="branch-primary" onClick={add}>
          + Add branch
        </button>
      )}
      <div className="business-options">
        <dialog ref={modal} aria-labelledby="branch-delete-title"
          onCancel={event=>{if(busy)event.preventDefault()}}
          onClose={()=>{setTarget(null);setError('')}}>
          <h2 id="branch-delete-title">Delete {target?.name}?</h2>
          <p>This branch will go inactive immediately. Customers and staff will lose access to this branch. You can restore this branch from Manage Branches within 30 days.</p>
          {target && error && <p role="alert">{error}</p>}
          <button disabled={busy} onClick={()=>modal.current?.close()}>Cancel</button>
          <button className="danger" disabled={busy || !target || !owner || rows.length<2 || !rows.some(b=>b.id===target.id && b.is_default===false)}
            onClick={()=>target && void change(target,{confirmed:true},true)}>
            {busy?'Deleting…':'Confirm deletion'}
          </button>
        </dialog>
      </div>
      {!target && error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!rows.some(b=>manage||b.active)&&<p role="status">{manage?'No branches yet. Add your first location.':'No active branches are assigned to you.'}</p>}
      {rows
        .filter((b) => manage || b.active)
        .map((b) => (
          <article key={b.id}>
            <h2>{b.name}</h2>
            <p>
              {b.is_default ? 'Default branch · ' : ''}
              {b.location_required
                ? 'Location review required'
                : b.active
                  ? 'Active'
                  : 'Inactive'}
            </p>
            {b.address && <p>{b.address}</p>}
            {manage && (
              <>
                <details>
                  <summary>Edit branch</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void change(
                        b,
                        Object.fromEntries(new FormData(e.currentTarget)),
                      );
                    }}
                  >
                    <label>
                      Branch display name
                      <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={120}
                        defaultValue={b.name}
                      />
                    </label>
                    <ContactEmailField label="Branch contact email" initial={b.contact_email} />
                    <button disabled={busy}>Save changes</button>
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
                      {b.active ? 'Deactivate' : 'Activate'}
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
                      Delete branch
                    </button>
                  )}
                </div>
              </>
            )}
          </article>
        ))}
      {owner && deleted.error && <p role="alert">Could not load deleted branches. <button onClick={deleted.reload}>Try again</button></p>}
      {owner && deleted.data?.map(b=>{
        const remaining=Date.parse(b.restore_until)-Date.parse(b.server_time)-elapsed;
        if(remaining<=0 || rows.some(row=>row.id===b.id))return null;
        const days=Math.ceil(remaining/86400000);
        return <article key={b.id}>
          <h2>{b.name}</h2>
          <p>Inactive · {days===1?'Less than a day':days+' days'} left to restore</p>
          <p>Restore by <time dateTime={b.restore_until}>{new Date(b.restore_until).toLocaleString()}</time>. Reassign staff after restoring.</p>
          <button className="branch-primary" disabled={busy} onClick={()=>void restore(b.id)}>Restore branch</button>
        </article>;
      })}
    </section>
  );
}
function Review({ branch }: { branch: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Review location status</summary>
      {open && <BranchLocation branch={branch} />}
    </details>
  );
}
