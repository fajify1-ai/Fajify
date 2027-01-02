import { useBusinessLanguage } from './businessLanguage';
import { useState, type FormEvent } from 'react';
import { platform } from '@faji/web-ui/client';
import { useScoped } from './workspace';
import { BusinessState } from './BusinessLoading';
import { BranchLocation } from './BranchLocation';
import { thumbnail } from './thumbnail';

type Venue = {
  name: string;
  address: string;
  display_name: string;
  category: string;
  registration: string;
  contact_name: string;
  established_year: number;
  summary: string;
  public_phone: string;
  public_email: string;
  instagram: string;
  verified: boolean;
  brand_images: Record<string, string> | null;
};
export function VenueSettings({
  page,
  branch,
  allowManualLocation=false,
  ticketing=false,
}: {
  page: string;
  branch: string;
  allowManualLocation?: boolean;
  ticketing?:boolean;
}) {
  const { tr } = useBusinessLanguage();
  const path = branch + '/presentation',
    resource = useScoped<Venue>(path);
  const [saved, setSaved] = useState<Venue>(),
    [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [changingLocation, setChangingLocation] = useState(false);
  const v = saved ?? resource.data;
  async function save(input: Record<string, unknown>, file?: File) {
    if (pending) return;
    setPending(true);
    setError('');
    setNotice('');
    try {
      if (file)
        input.value = await thumbnail(file, input.section === 'cover' ? 3 : 1);
      setSaved(await platform<Venue>(path, input, 'PATCH'));
      setNotice(tr("Changes saved."));
    } catch (e) {
      setError(e instanceof Error ? tr(e.message) : tr("Unable to save changes."));
    } finally {
      setPending(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (key: string) => String(form.get(key) ?? '').trim();
    void save(
      page === 'Profile'
        ? {
            section: 'profile',
            value: get('description'),
            year: Number(get('year')) || undefined,
          }
        : {
            section: 'contact',
            value: get('phone'),
            email: get('email'),
            instagram: get('instagram').replace(/^@/, ''),
          },
    );
  }
  const images = v?.brand_images ?? {};
  const slots = ['photo1', 'photo2', 'photo3', 'photo4', 'photo5', 'photo6'];
  const next = slots.find((slot) => !images[slot]);
  function upload(section: string, label: string) {
    return (
      <label className={'brand-slot ' + section}>
        {images[section] && <img alt={section} src={images[section]} />}
        <span>{label}</span>
        <input
          aria-label={label}
          type="file"
          accept="image/jpeg,image/png"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void save({ section }, file);
          }}
        />
      </label>
    );
  }
  return (
    <BusinessState
      loading={resource.loading}
      error={resource.error}
      retry={resource.reload}
    >
      {v && (
        <>
          <p>{v.name}</p>
          {page === 'Gallery' ? (
            <article className="brand-panel">
              <h2>{tr("Brand images")}</h2>
              <p>{tr("Public JPG or PNG photos up to 5 MB each.")}</p>
              {upload(
                'cover',
                images.cover ? tr("Change cover photo") : tr("Add cover photo"),
              )}
              <div className="logo-row">
                {upload('logo', images.logo ? tr("Change logo") : tr("Add logo"))}
                <div>
                  <h3>{tr("Profile logo")}</h3>
                  <p>{tr("Use a square image.")}</p>
                </div>
              </div>
              {['cover', 'logo'].map(
                (slot) =>
                  images[slot] && (
                    <button
                      key={slot}
                      disabled={pending}
                      onClick={() => save({ section: slot, value: '' })}
                    >
                      {tr("Remove {photo}", { photo: tr(slot === "cover" ? "Cover photo" : "Logo") })}
                    </button>
                  ),
              )}
              <h3>{tr("Gallery photos")}</h3>
              <div className="brand-grid">
                {slots.map(
                  (slot, index) =>
                    images[slot] && (
                      <div key={slot} className="brand-slot">
                        <img src={images[slot]} alt={tr("Gallery photo {count}", { count: index + 1 })} />
                        <button
                          aria-label={tr("Remove {photo}", { photo: tr("Gallery photo {count}", { count: index + 1 }) })}
                          disabled={pending}
                          onClick={() => save({ section: slot, value: '' })}
                        >
                          ×
                        </button>
                      </div>
                    ),
                )}
                {next && upload(next, tr("+ Add photo"))}
              </div>
              <p>{tr("{count} of {max} photos", { count: slots.filter((s) => images[s]).length, max: slots.length })}</p>
            </article>
          ) : (
            <form onSubmit={submit}>
              {page === 'Profile' ? (
                <>
                  <label>
                    {tr("Business name")}
                    <input readOnly value={v.display_name} />
                  </label>
                  <label>
                    {tr("Category")}
                    <input readOnly value={v.category || tr("Not supplied")} />
                  </label>
                  <label>
                    {tr("Registration number")}
                    <input readOnly value={v.registration || tr("Not supplied")} />
                  </label>
                  <label>
                    {tr("Year established")}
                    <input
                      name="year"
                      type="number"
                      min="1000"
                      max={new Date().getFullYear()}
                      defaultValue={v.established_year ?? ''}
                    />
                  </label>
                  <label>
                    {tr("Registration contact")}
                    <input readOnly value={v.contact_name || tr("Not supplied")} />
                  </label>
                  <label>
                    {tr("Description")}
                    <textarea
                      name="description"
                      rows={4}
                      maxLength={2000}
                      defaultValue={v.summary ?? ''}
                    />
                  </label>
                </>
              ) : (
                <>
                  {!ticketing&&<label>
                    {tr("Address")}
                    <textarea
                      readOnly
                      rows={2}
                      value={v.address || tr("No approved address")}
                    />
                  </label>}
                  <label>
                    {tr("Public phone")}
                    <input
                      name="phone"
                      type="tel"
                      maxLength={40}
                      defaultValue={v.public_phone ?? ''}
                    />
                  </label>
                  <label>
                    {tr("Public email")}
                    <input
                      name="email"
                      type="email"
                      maxLength={254}
                      defaultValue={v.public_email ?? ''}
                    />
                  </label>
                  <label>
                    Instagram
                    <input
                      name="instagram"
                      maxLength={31}
                      placeholder="@venue"
                      defaultValue={v.instagram ?? ''}
                    />
                  </label>
                  {!ticketing&&<div className="venue-row">
                    Google Maps{' '}
                    <strong className={v.verified ? 'verified' : ''}>
                      {v.verified
                        ? tr("Verified location ✓")
                        : tr("Location awaiting verification")}
                    </strong>
                  </div>}
                </>
              )}
              <button className="venue-save" disabled={pending}>
                {tr("Save changes")}
              </button>
            </form>
          )}
          {pending && <p role="status">{tr("Saving…")}</p>}
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          {page === 'Location' && !ticketing && (
            <details
              onToggle={(event) =>
                setChangingLocation(event.currentTarget.open)
              }
            >
              <summary>{tr("Request an address or map change")}</summary>
              {changingLocation && <BranchLocation allowManual={allowManualLocation} branch={branch} />}
            </details>
          )}
        </>
      )}
    </BusinessState>
  );
}
