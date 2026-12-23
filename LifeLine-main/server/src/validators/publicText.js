export function containsContactDetails(value) {
  return /[^\s@]+@[^\s@]+/.test(value) || /(?:\d[ .()+-]*){7,}/.test(value);
}
