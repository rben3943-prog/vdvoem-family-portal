import sharp from 'sharp';
export async function preparePhoto(value:unknown){
 if(typeof value!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length>1100000)throw new Error('Выберите фотографию JPEG, PNG или WebP размером до 20 МБ.');
 const input=Buffer.from(value.slice('data:image/jpeg;base64,'.length),'base64');
 const processor=sharp(input,{limitInputPixels:20000000,animated:false});
 const meta=await processor.metadata();if(meta.format!=='jpeg')throw new Error('Не удалось прочитать фотографию. Выберите другой снимок.');
 // Re-encoding strips EXIF/location metadata and bounds stored image size.
 const result=await processor.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:80,mozjpeg:true}).toBuffer({resolveWithObject:true});
 if(result.data.length>600000)throw new Error('Фотография слишком большая. Попробуйте другой снимок.');
 return {image:result.data,width:result.info.width,height:result.info.height};
}
