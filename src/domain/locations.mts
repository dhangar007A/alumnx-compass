// Keep location matching explicit. A remote listing without a city cannot
// establish that the employer is hiring in a particular city.
const cities = [
  "Bengaluru",
  "Hyderabad",
  "Mumbai",
  "Navi Mumbai",
  "Pune",
  "Chennai",
  "Delhi",
  "Noida",
  "Gurugram",
  "Kolkata",
  "Ahmedabad",
  "Jaipur",
  "Indore",
  "Kochi",
  "Coimbatore",
  "Chandigarh",
  "Bhubaneswar",
  "Nagpur",
  "Mysuru",
  "Lucknow",
  "Thane",
  "Visakhapatnam",
  "Surat",
  "Vadodara",
  "Patna",
  "Bhopal",
];
const names = new Map(cities.map((city) => [city.toLowerCase(), city]));
for (const [alias, city] of Object.entries({
  bangalore: "Bengaluru",
  gurgaon: "Gurugram",
  calcutta: "Kolkata",
  "new delhi": "Delhi",
  bombay: "Mumbai",
  mysore: "Mysuru",
  cochin: "Kochi",
  vizag: "Visakhapatnam",
}))
  names.set(alias, city);
const pattern = [...names.keys()].sort((a, b) => b.length - a.length).join("|");
export function locations(text: string) {
  return [...text.matchAll(new RegExp("\\b(?:" + pattern + ")\\b", "gi"))].map(
    (m) => ({
      name: names.get(m[0].toLowerCase())!,
      text: m[0],
    }),
  );
}
export function inCity(location: string, city: string) {
  const key = city.trim().toLowerCase();
  const name = names.get(key);
  return name
    ? locations(location).some((loc) => loc.name === name)
    : location.split(/[,|/]/).some((part) => part.trim().toLowerCase() === key);
}
