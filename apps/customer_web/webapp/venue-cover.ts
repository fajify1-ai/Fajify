import type {Schema} from '@faji/web-ui/types'

/** Map only the expected same-origin media route to the web gateway. */
export function discoveryVenueCover(venue: Pick<Schema<'VenueView'>,'id'|'cover'>) {
 const {cover}=venue
 if(!cover)return {image:'',coverAlt:''}
 const apiPath=`/api/v1/discovery/venues/${venue.id}/cover`
 if(/^[0-9a-f-]{36}$/i.test(venue.id)&&cover.url===apiPath)
  return {image:apiPath.replace('/api/v1/','/api/platform/'),coverAlt:cover.alt}
 try {
  const url=new URL(cover.url)
  if(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&(!url.port||url.port==='443'))
   return {image:cover.url,coverAlt:cover.alt}
 }catch{/* Missing or unsupported media uses the branded cover. */}
 return {image:'',coverAlt:''}
}
