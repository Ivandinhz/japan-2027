// Firebase settings for the JAPAN 2027 site. These values are not secret:
// each person's password and firestore.rules are what keep the data private.
export const firebaseConfig = {
  "apiKey": "AIzaSyCjeN2wBxjei3JEEK76H-a2Fo1KuwQOFrs",
  "authDomain": "japan-2027-idf.firebaseapp.com",
  "projectId": "japan-2027-idf",
  "storageBucket": "japan-2027-idf.firebasestorage.app",
  "messagingSenderId": "238019555141",
  "appId": "1:238019555141:web:dd3306ba6f85c03b30582c"
};
// Each person signs in as <name>@japan2027.trip, e.g. ivan@japan2027.trip.
export const TRIP_DOMAIN = 'japan2027.trip';
// Kept so a stale cached copy of the old page still loads and can sign out.
export const TRIP_EMAIL = 'crew@japan2027.trip';
export const CREW_LOGINS = ['Ivan', 'Shae', 'Joeyy', 'Sammie', 'Isaac', 'Alex'];
