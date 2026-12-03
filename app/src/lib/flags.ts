/** Where the live map lives.
 *
 *  true  — behind the campus tab: a strip of map shows above the campus card, and pulling the card down gives the
 *          map the whole screen. The social tab has no map, only a line saying which friends are out.
 *  false — the earlier layout: the map sits behind the social tab's chats, and campus has its banner photo.
 *
 *  Both layouts are kept in the code. To switch back, change this one word and deploy. */
export const MAP_ON_CAMPUS = false;
