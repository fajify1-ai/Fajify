'use client';
import { useBusinessLanguage } from './businessLanguage';
import {thumbnail} from './thumbnail';
import {eventArtworkPhotos} from './eventArtwork';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { money, platform, useResource, requestKey } from '@faji/web-ui/client';
import type { MerchantRow } from '@faji/web-ui/types';
import { BusinessState } from './BusinessLoading';
export type DraftKind = 'product' | 'service' | 'event' | 'package';

type Item = MerchantRow & {
  service_paused?: boolean;
  description?: string;
  menu_photo?: string;
  menu_category?: string;
};
function Thumbnail({ branch, item }: { branch: string; item: Item }) {
  const media = useResource<{
    data: { items: { url: string; alt: string }[] };
  }>(item.menu_photo ? null : branch + '/catalogue/' + item.id + '/media');
  const image = item.menu_photo
    ? { url: item.menu_photo, alt: item.name ?? '' }
    : media.data?.data.items[0];
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image?.url]);
  return (
    <div className="menu-thumbnail">
      {image && !failed ? (
        <img
          src={image.url}
          alt={image.alt}
          onError={() => setFailed(true)}
          referrerPolicy="no-referrer"
        />
      ) : (
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8" cy="8" r="2" />
          <path d="m3 18 6-6 4 4 3-3 5 5" />
        </svg>
      )}
    </div>
  );
}
function MenuRow({
  item,
  branch,
  canManage,
  canTransact,
  reload,
  onEdit,
}: {
  item: Item;
  branch: string;
  canManage: boolean;
  canTransact: boolean;
  reload: () => void;
  onEdit: () => void;
}) {
  const { tr } = useBusinessLanguage();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const lock = useRef(false);
  async function toggle() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await platform(
        branch + '/catalogue/' + item.id,
        { published: !item.published },
        'PATCH',
      );
      reload();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Unable to update availability.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <article className="menu-row" data-editable={canManage || undefined}>
      <Thumbnail branch={branch} item={item} />
      <div className="menu-item-info">
        <h2 className="menu-item-name">{item.name}</h2>
        <p>{item.menu_category || tr(({product:'Product',service:'Service',package:'Package',event:'Event'} as Record<string,string>)[item.kind??''] ?? item.kind??'')}</p>
        <strong>
          {item.price_minor != null
            ? money(item.price_minor, item.currency)
            : tr("Price unavailable")}
        </strong>
      </div>
      {canManage && <button type="button" className="menu-edit-target" aria-label={item.name??tr("Edit Menu Item")} aria-haspopup="dialog" onClick={onEdit}/>}
      <div className="menu-availability">
        <button
          role="switch"
          aria-checked={!!item.published}
          aria-label={tr('Publication of {name}',{name:item.name??''})}
          disabled={!canManage || busy || (!item.published && !canTransact)}
          onClick={toggle}
        >
          <span />
        </button>
        <small className={item.published ? 'is-published' : ''}>
          {busy
            ? tr("Saving…")
            : item.published
              ? item.service_paused
                ? tr("Paused")
                : tr("Available")
              : tr(canTransact?"Off":"Draft")}
        </small>
      </div>
      {error && (
        <p className="menu-error" role="alert">
          {tr(error)}
        </p>
      )}
    </article>
  );
}
export function MenuSheet({
  branch,
  item,
  duplicateFrom,
  items,
  canTransact,
  availabilityName,
  initialKind,
  eventFlow=false,
  onClose,
  reload,
}: {
  branch: string;
  item: Item | null;
  duplicateFrom?: Item;
  items: Item[];
  canTransact: boolean;
  onClose: () => void;
  availabilityName?: string;
  initialKind?: DraftKind;
  eventFlow?: boolean;
  reload: (message: string, id: string) => void;
}) {
  const { tr } = useBusinessLanguage();
  // A duplicate is only a new event draft. Never reuse source identity,
  // schedule, stock, links, access grants or any publication state.
  const preset = item ?? (eventFlow ? duplicateFrom : undefined);
  const duplicatePhoto=duplicateFrom?.menu_photo;
  const copyPhoto=typeof duplicatePhoto==='string'&&duplicatePhoto.length<=56000&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(duplicatePhoto)?duplicatePhoto:'';
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [photo, setPhoto] = useState(item?.menu_photo ?? (eventFlow?copyPhoto:'')),
    [artwork,setArtwork]=useState<string|undefined>(undefined),
    [key] = useState(requestKey);
  const forAvailability = availabilityName !== undefined;
  const categories = Array.from(
    new Set([
      ...(eventFlow ? ['Events'] : forAvailability ? ['Experiences'] : ['Mains', 'Starters', 'Drinks', 'Desserts']),
      ...items.map((i) => i.menu_category).filter((c): c is string => !!c),
    ]),
  );
  const [custom, setCustom] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [fieldError, setFieldError] = useState<{name:string;message:string} | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function archive() {
    if (!item || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await platform(branch + '/catalogue/' + item.id, { active: false, published: false }, 'PATCH');
      reload(tr('{name} archived.',{name:item.name??''}),item.id);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to archive item.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || busy) return;
    const form = new FormData(event.currentTarget),
      name = String(form.get('name')).trim(),
      price = String(form.get('price')),
      category = String(form.get('category')).trim();
    const minor = Math.round(Number(price) * 100);
    if (
      name.length < 2 ||
      !category ||
      !/^\d+(\.\d{1,2})?$/.test(price) ||
      !Number.isSafeInteger(minor) ||
      minor < 0
    ) {
      setError(
        'Enter a name, category and a valid price with up to two decimal places.',
      );
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const published = canTransact && !(eventFlow&&!item) && (forAvailability || form.has('publish'));
      const saved = await platform<{id:string}>(branch + '/menu', {
        id: item?.id,
        requestKey: key,
        name,
        priceMinor: minor,
        description: String(form.get('description')),
        kind: item?.kind ?? (eventFlow?'event':String(form.get('kind'))),
        photo,
        ...(eventFlow&&artwork!==undefined?{eventArtwork:artwork}:eventFlow&&!item&&duplicateFrom&&photo&&photo===copyPhoto?{eventArtworkSourceId:duplicateFrom.id}:{}),
        category,
        published,
      });
      reload(
        published
          ? tr('{name} saved. Service settings control customer visibility.',{name})
          : tr('{name} saved off the public menu.',{name}),
        saved.id,
      );
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save item.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const photoGraphic = photo ? (
              <img src={artwork||photo} alt={tr("Item preview")} />
            ) : (
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="9" cy="9" r="2" />
                <path d="m3 18 6-6 4 4 3-3 5 5" />
              </svg>
            );
  return (
    <dialog
      ref={dialog}
      className={'menu-sheet'+(eventFlow?' v2-event-editor':'')}
      aria-labelledby="menu-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      {!eventFlow&&<div className="menu-handle" />}
      {eventFlow&&<div className="v2-event-editor-top"><button type="button" disabled={busy} onClick={onClose} aria-label={tr("Close")}>×</button>{!item&&<><div role="progressbar" aria-label={tr("Step 1 of 3")} aria-valuemin={0} aria-valuemax={3} aria-valuenow={1}><span style={{width:"33.333%"}}/></div><small>1/3</small></>}</div>}
      <header>
        <h2 id="menu-sheet-title">{eventFlow?tr(item?"Edit event":"The basics"):forAvailability ? tr("Create a service or package") : item ? tr("Edit Menu Item") : tr("Add Menu Item")}</h2>
        {!eventFlow&&<button disabled={busy} onClick={onClose} aria-label={tr("Close")}>
          ×
        </button>}
      </header>
      {eventFlow&&!item&&<p className="v2-event-editor-subtitle">{tr("What buyers see first.")}</p>}
      {archiving && <section className="menu-archive-confirmation">
        <p>{tr('Archive {name}? It will be removed from this branch’s menu.',{name:item?.name??''})}</p>
        {error&&<p className="menu-error" role="alert">{tr(error)}</p>}
        <button type="button" autoFocus disabled={busy} onClick={()=>{setError('');setArchiving(false);}}>{tr("Cancel")}</button>
        <button type="button" disabled={busy} onClick={()=>void archive()}>{busy?tr("Archiving…"):tr("Confirm archive")}</button>
      </section>}
      <form hidden={archiving} onSubmit={save} onChange={event=>{
        if(event.target instanceof HTMLElement&&event.target.getAttribute('name')===fieldError?.name)setFieldError(null);
      }} onInvalid={event=>{
        const input=event.target;
        if(!(input instanceof HTMLInputElement||input instanceof HTMLSelectElement))return;
        const messages:Record<string,string>={
          name:'Enter an item name of at least two characters.',
          category:'Select or enter a category.',
          price:'Enter zero or a positive price with up to two decimal places.',
        };
        if(!messages[input.name])return;
        event.preventDefault();
        if(event.currentTarget.querySelector(':invalid')===input){
          setFieldError({name:input.name,message:messages[input.name]});
          input.focus();
        }
      }}>
        <label>
          {tr(eventFlow?"Event flyer":"Item photo")}
          <span className="photo-target">
            {eventFlow ? <span className="v2-event-photo-frame">{photoGraphic}</span> : photoGraphic}
            {photo ? tr("Replace photo") : tr("Tap to upload photo")}
            <small>{tr("JPG or PNG · up to 5 MB")}{eventFlow && <span className="v2-event-photo-dimensions">{tr("Best fit: 1280 × 720 px · All dimensions accepted")}</span>}</small>
            <input
              type="file"
              accept="image/png,image/jpeg"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                setBusy(true);
                setError('');
                try {
                  if(eventFlow){const result=await eventArtworkPhotos(file);setPhoto(result.thumbnail);setArtwork(result.artwork);}
                  else setPhoto(await thumbnail(file,1));
                } catch {
                  setError('Choose a valid JPG or PNG up to 5 MB.');
                } finally {
                  setBusy(false);
                }
              }}
            />
          </span>
        </label>
        {photo && (
          <button type="button" onClick={() => {setPhoto('');if(eventFlow)setArtwork('');}}>
            {tr("Remove photo")}
          </button>
        )}
        <label>
          {tr(eventFlow?"Event name":"Name")}
          <input
            name="name"
            required
            minLength={2}
            maxLength={160}
            defaultValue={item?.name ?? (preset?.name?tr('{name} (copy)',{name:preset.name}).slice(0,160):availabilityName)}
            placeholder={eventFlow?tr("e.g. Sunday brunch"):forAvailability ? tr("e.g. Sunday brunch") : tr("e.g. Grilled Snapper")}
            aria-invalid={fieldError?.name==='name'||undefined}
            aria-describedby={fieldError?.name==='name'?'menu-name-error':undefined}
          />
        </label>
        {fieldError?.name==='name'&&<p id="menu-name-error" className="menu-error" role="alert">{tr(fieldError.message)}</p>}
        <div className="category-heading">
          <label htmlFor="menu-category">{tr("Category")}</label>
          <button type="button" onClick={() => setCustom(!custom)}>
            {custom ? tr("Choose existing") : '+ '+tr('Create category')}
          </button>
        </div>
        {custom ? (
          <input
            id="menu-category"
            aria-invalid={fieldError?.name==='category'||undefined}
            aria-describedby={fieldError?.name==='category'?'menu-category-error':undefined}
            name="category"
            required
            maxLength={50}
            placeholder={tr("New category name")}
          />
        ) : (
          <select
            id="menu-category"
            aria-invalid={fieldError?.name==='category'||undefined}
            aria-describedby={fieldError?.name==='category'?'menu-category-error':undefined}
            name="category"
            required
            defaultValue={preset?.menu_category ?? (eventFlow?'Events':forAvailability ? 'Experiences' : '')}
          >
            <option value="">{tr("Select a category")}</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
        {fieldError?.name==='category'&&<p id="menu-category-error" className="menu-error" role="alert">{tr(fieldError.message)}</p>}
        <label>
          {tr('Price ({currency})',{currency:item?.currency??'NGN'})}
          <input
            name="price"
            type="number"
            min="0"
            step="0.01"
            required
            defaultValue={
              preset?.price_minor != null
                ? Number(preset.price_minor) / 100
                : undefined
            }
            placeholder="0"
            aria-invalid={fieldError?.name==='price'||undefined}
            aria-describedby={fieldError?.name==='price'?'menu-price-hint menu-price-error':'menu-price-hint'}
          />
        </label>
        <small id="menu-price-hint">{tr("Enter 0 for a complimentary item.")}</small>
        {fieldError?.name==='price'&&<p id="menu-price-error" className="menu-error" role="alert">{tr(fieldError.message)}</p>}
        {!item && !eventFlow && (
          <label>
            {tr("Type")}
            <select name="kind" defaultValue={initialKind ?? (forAvailability ? 'service' : 'product')}>
              {!forAvailability && <option value="product">{tr("Product · customer orders")}</option>}
              <option value="service">{tr("Service")}</option>
              <option value="package">{tr("Package")}</option>
              {!forAvailability && <option value="event">{tr("Event")}</option>}
            </select>
          </label>
        )}
        <label>
          {tr("Description")}
          <textarea
            name="description"
            maxLength={4000}
            defaultValue={preset?.description ?? ''}
          />
        </label>
        {!forAvailability && (!eventFlow||!!item) && <label className="publish-choice">
          <input
            name="publish"
            type="checkbox"
            disabled={!canTransact}
            defaultChecked={canTransact && (item?.published ?? initialKind!=='event')}
          />
          {tr("Available to customers")}
        </label>}
        {eventFlow&&!item&&<small>{tr("Save the event as a draft, then configure its schedule and ticket inventory.")}</small>}
        {!canTransact && (
          <small>{tr("Save as a draft until the business is approved.")}</small>
        )}
        {error && <p role="alert">{tr(error)}</p>}
        <button className="menu-save" disabled={busy} type="submit">
          {busy ? tr("Saving…") : forAvailability ? tr(canTransact?"Publish item":"Save draft") : eventFlow&&!item?tr("Save draft and continue"):tr("Save Item")}
        </button>
        {item&&<button type="button" className="menu-archive" disabled={busy} onClick={()=>{setError('');setArchiving(true);}}>{tr("Archive item")}</button>}
      </form>
    </dialog>
  );
}
export default function MenuView({
  branch,
  canManage,
  canTransact,
  resource,
  initialDraftKind,
  onDraftOpened,
}: {
  branch: string;
  canManage: boolean;
  canTransact: boolean;
  initialDraftKind?: DraftKind;
  onDraftOpened: () => void;
  resource: ReturnType<typeof useResource<Item[]>>;
}) {
  const { tr } = useBusinessLanguage();
  const [notice, setNotice] = useState('');
  const [sheet, setSheet] = useState<{ item: Item | null; kind?: DraftKind } | null>(
    initialDraftKind ? { item: null, kind: initialDraftKind } : null,
  );
  useEffect(() => { if (initialDraftKind) onDraftOpened(); }, [initialDraftKind, onDraftOpened]);
  return (
    <section className="menu-page">
      {!branch ? (
        <p>{tr("Select a branch to manage menu items.")}</p>
      ) : (
        <>
          <div className="menu-toolbar">
            <h2>
              {resource.data
                ? tr(resource.data.length===1?'{count} menu item':'{count} menu items',{count:resource.data.length})
                : tr("Menu items")}
            </h2>
            {canManage && (
              <button type="button" onClick={() => setSheet({ item: null })}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>
                <span>{tr('Add menu item')}</span>
              </button>
            )}
          </div>
          {notice && <p role="status">{notice}</p>}
          {resource.data?.some((row) => row.service_paused) && (
            <p className="menu-photo-note">
              {tr("Items in paused services stay hidden until you enable the service in Services.")}
            </p>
          )}
          <BusinessState
            loading={resource.loading || (!resource.data && !resource.error)}
            error={resource.error}
            retry={resource.reload}
          >
            {resource.data?.map((item) => (
              <MenuRow
                key={item.id}
                item={item}
                branch={branch}
                canManage={canManage}
                canTransact={canTransact}
                reload={() => {
                  setNotice('');
                  resource.reload();
                }}
                onEdit={() => setSheet({ item })}
              />
            ))}
            {resource.data?.length === 0 && (
              <article className="faji-card v2-empty-state"><svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 9h6m-6 4h6m-6 4h3"/></svg><h2>{tr("No menu items yet.")}</h2><p>{tr("Add your first menu item to build your catalogue.")}</p></article>
            )}
          </BusinessState>
          {canManage && !resource.loading && !resource.error && !!resource.data?.length && (
            <p className="menu-edit-hint">{tr("Tap to edit menu")}</p>
          )}
        </>
      )}
      {sheet && canManage && branch && (
        <MenuSheet
          branch={branch}
          item={sheet.item}
          initialKind={sheet.kind}
          items={resource.data ?? []}
          canTransact={canTransact}
          reload={(msg) => {
            resource.reload();
            setNotice(msg);
          }}
          onClose={() => setSheet(null)}
        />
      )}
    </section>
  );
}
