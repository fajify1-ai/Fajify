import {BadRequestException} from '@nestjs/common';

export function validCoordinatePair(latitude:unknown,longitude:unknown):boolean {
 return typeof latitude==='number'&&Number.isFinite(latitude)&&Math.abs(latitude)<=90
  &&typeof longitude==='number'&&Number.isFinite(longitude)&&Math.abs(longitude)<=180;
}

export function optionalCoordinates(latitude:unknown,longitude:unknown){
 if(latitude===undefined&&longitude===undefined)return {};
 if(!validCoordinatePair(latitude,longitude))throw new BadRequestException('Provide a valid latitude and longitude together');
 return {latitude:latitude as number,longitude:longitude as number};
}
