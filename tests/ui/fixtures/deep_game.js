// A scripted game: [result, gain, player?, playChipIndex]  (player = index into the player chips)
// Drives: 1) 8-play TD drive + PAT good  2) 3 and out (punt)  3) INT  4) 4th-down stop  5) Q3 TD + PAT no good  6) fumble  7) Q4 sack/scramble drive, FG range end
module.exports=[
 {q:1,start:'ko'},
 ['Rush',4,0,0],['Complete',12,1,1],['Rush',-2,0,0],['Complete',9,2,1],['Scramble',6,null,2],['Rush',15,3,0],['Incomplete',0,1,1],['Complete',29,2,1,'TD'],
 {try:'good'},
 {start:'ko'},
 ['Rush',3,0,0],['Incomplete',0,2,1],['Complete',4,1,1],
 {end:1},
 {start:'punt'},
 ['Rush',7,3,0],['Interception',0,1,1],
 {q:2},{start:'ko'},
 ['Complete',8,2,1],['Rush',1,0,0],['Rush',0,0,0],['Rush',0,3,0],
 {q:3},{start:'ko'},
 ['Rush',55,0,0],['Rush',20,3,0,'TD'],
 {try:'no'},
 {start:'ko'},
 ['Complete',6,1,1],['Fumble',0,0,0],
 {q:4},{start:'ko'},
 ['Sack',-7,null,1],['Scramble',11,null,2],['Complete',14,2,1],['Rush',5,0,0],['Rush',2,3,0],['Complete',3,1,1],
 {end:1}
];
