const sharp = require("sharp"); // import sharp so we can inspect uploaded image metadata

const analyzeImageQuality = async (file) => { // create function to evaluate technical image quality
  if (!file) { // if no file was uploaded
    return { // return default empty image result
      exists: false, // no image exists
      mimeValid: false, // file type cannot be valid
      sizeValid: false, // file size cannot be valid
      width: 0, // width is zero
      height: 0, // height is zero
      score: 0, // quality score is zero
      notes: "No image uploaded.", // explanation message
    }; // end return object
  } // end no-file block

  const mimeValid = ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype); // allow only jpg, png, webp
  const sizeValid = file.size <= 5 * 1024 * 1024; // allow max 5MB file size

  let width = 0; // prepare width variable
  let height = 0; // prepare height variable
  let score = 0; // start technical score from zero
  const notes = []; // collect quality notes

  try { // try reading metadata using sharp
    const metadata = await sharp(file.path).metadata(); // get image metadata
    width = metadata.width || 0; // save width if available
    height = metadata.height || 0; // save height if available
  } catch (error) { // if metadata reading fails
    notes.push("Could not read image metadata."); // store note
  } // end try-catch for metadata

  if (mimeValid) { // if image type is valid
    score += 25; // add 25 points
  } else { // if image type is invalid
    notes.push("Invalid image type."); // add note
  } // end mime check

  if (sizeValid) { // if file size is valid
    score += 20; // add 20 points
  } else { // if file is too large
    notes.push("Image exceeds size limit."); // add note
  } // end size check

  if (width >= 700 && height >= 700) { // if image resolution is acceptable
    score += 30; // add 30 points
  } else { // if resolution is weak
    notes.push("Low image resolution."); // add note
  } // end resolution check

  if (width >= 1000 && height >= 1000) { // if image is very clear
    score += 15; // add extra 15 points
  } // end extra resolution bonus

  if (file.size >= 50 * 1024) { // if file is not suspiciously tiny
    score += 10; // add 10 more points
  } else { // if file is too tiny
    notes.push("Image file is too small and may lack detail."); // add note
  } // end file-size-depth check

  return { // return final technical image quality result
    exists: true, // image exists
    mimeValid, // whether type is valid
    sizeValid, // whether size is valid
    width, // final width
    height, // final height
    score, // final technical score
    notes: notes.length ? notes.join(" ") : "Image quality acceptable.", // notes or success message
  }; // end return object
}; // end function

module.exports = { analyzeImageQuality }; // export function