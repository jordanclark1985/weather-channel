/* Extras for the ticker: jokes, facts, days worth counting down to, and where the headlines come from. */
var Fun=(function(){
var jokes=[
'What do you call dangerous precipitation? A rain of terror.','Why did the weather forecaster bring a bar of soap to work? The forecast called for showers.',
'What does a cloud wear under its raincoat? Thunderwear.','How do hurricanes see? With one eye.','What did one raindrop say to the other? Two’s company, three’s a cloud.',
'What do snowmen eat for breakfast? Frosted flakes.','What do you call a snowman in July? A puddle.','Why was the snowman looking through the carrots? He was picking his nose.',
'What falls but never gets hurt? Snow.','What’s the difference between weather and climate? You can’t weather a tree, but you can climate.','Why is fog so bad at secrets? It always lifts.',
'What did the tornado say to the sports car? Want to go for a spin?','What’s a tornado’s favorite game? Twister.','Why did the sun skip college? It already had a million degrees.',
'What do you call two straight days of rain in Minnesota? A weekend.','Minnesota has two seasons: winter and road construction.','How cold is it? The snowmen are asking to come inside.',
'It was so windy today my neighbor’s trash finally took itself out.','I told my beer a weather joke. It went flat.','Why do brewers make great friends? They’re always hopping.',
'What’s a brewer’s favorite exercise? Hops.','I’m on a whiskey diet. I’ve lost three days already.','What do you call a bear with no beer? Just a b-ar.',
'Why did the beer go to school? To get a little more hoppy.','I made a joke about a barrel once. It was a real stave-splitter.','What’s a ghost’s favorite drink? Anything with boos.',
'A whiskey a day keeps the doctor away, if you throw it hard enough.','What did the bartender say to the snowman? We only serve chillers.','Why did the bourbon break up with the ice? It felt watered down.',
'What do you call a fake Irish stone? A sham rock. Pairs well with a real Irish whiskey.','Why don’t scientists trust atoms? They make up everything.','I used to hate facial hair, but then it grew on me.',
'What do you call a fish wearing a bowtie? Sofishticated.','Why did the scarecrow win an award? He was outstanding in his field.','What do you call cheese that isn’t yours? Nacho cheese.',
'Why did the deer need braces? He had buck teeth.','What do you call a deer with no eyes? No idea.','Where do fish keep their money? In the river bank.','What’s brown and sticky? A stick.','Parallel lines have so much in common. It’s a shame they’ll never meet.'];
var facts=[
'Bourbon has to be made in the United States, but not in Kentucky','Bourbon must be made from at least 51 percent corn','Straight bourbon has to be aged at least two years in new charred oak',
'Bottled in bond means 100 proof, aged at least four years, and made at one distillery in one season','The whiskey that evaporates from a barrel is called the angel’s share','Whiskey stops aging once it is bottled',
'Scotch has to be aged at least three years in oak, in Scotland','Scotland, Canada and Japan spell it whisky. Ireland and most of the U.S. spell it whiskey','Rye whiskey in the U.S. must be at least 51 percent rye',
'Whiskey comes out of the still clear. Its color comes from the barrel','A standard whiskey barrel holds about 53 gallons','Congress declared bourbon a distinctive product of the United States in 1964',
'Beer has four main ingredients: water, malted grain, hops and yeast','Ales ferment warm and lagers ferment cold','Lager comes from a German word for storing','Hops are related to cannabis',
'Bavaria’s beer purity law dates to 1516','Brown bottles protect beer from light, which can make it taste skunky','IBU stands for International Bitterness Units','The study of brewing is called zymurgy',
'Czechia drinks more beer per person than any other country','The oldest known beer recipe is about 3,900 years old, from Sumer','A U.S. beer barrel is 31 gallons, and a full-size keg is half of that',
'Prohibition ended on December 5, 1933','La Crosse was home to the G. Heileman Brewing Company, maker of Old Style','Cheers: a pint glass in the U.S. usually holds 16 ounces, but a British pint is 20',
'A bolt of lightning is about five times hotter than the surface of the sun','Thunder can usually be heard up to about 10 miles away','Ten inches of snow melts down to roughly one inch of water'];
/* month, day; or month, weekday, which one */
var dates=[['New Year’s Day',1,1],['St. Patrick’s Day',3,17],['National Beer Day',4,7],['World Whisky Day',5,0,6,3],['National Bourbon Day',6,14],['Independence Day',7,4],['International Beer Day',8,0,5,1],['Halloween',10,31],['Thanksgiving',11,0,4,4],['Repeal Day, the end of Prohibition',12,5],['Christmas',12,25]];
function on(d,y){if(d.length===3)return new Date(y,d[1]-1,d[2]);var f=new Date(y,d[1]-1,1);return new Date(y,d[1]-1,1+(d[3]-f.getDay()+7)%7+(d[4]-1)*7)}
function countdowns(now){
 var t=new Date(now.getFullYear(),now.getMonth(),now.getDate()),l=[];
 dates.forEach(function(d){var x=on(d,t.getFullYear());if(x<t)x=on(d,t.getFullYear()+1);l.push({n:d[0],days:Math.round((x-t)/864e5)})});
 return l.sort(function(a,b){return a.days-b.days}).slice(0,3).map(function(x){return x.days===0?'Today is '+x.n+'. Cheers!':x.days===1?x.n+' is tomorrow':x.days+' days until '+x.n})}
/* Mean lunar month from a known new moon: good to about half a day. */
function moon(now){
 var M=29.530588,a=((now-Date.UTC(2000,0,6,18,14))/864e5%M+M)%M,p=a/M,full=((.5-p)+1)%1*M,lit=Math.round((1-Math.cos(2*Math.PI*p))*50);
 var n=p<.03||p>.97?'New moon':p<.22?'Waxing crescent':p<.28?'First quarter':p<.47?'Waxing gibbous':p<.53?'Full moon':p<.72?'Waning gibbous':p<.78?'Last quarter':'Waning crescent';
 return n+', '+lit+'% lit'+(n==='Full moon'?'':'. Next full moon in about '+Math.max(1,Math.round(full))+(Math.round(full)>1?' days':' day'))}
function shuffle(l,seed){l=l.slice();for(var i=l.length-1;i>0;i--){seed=(seed*9301+49297)%233280;var j=Math.floor(seed/233280*(i+1)),t=l[i];l[i]=l[j];l[j]=t}return l}
return{jokes:jokes,facts:facts,countdowns:countdowns,moon:moon,shuffle:shuffle,
 /* WordPress sites that let other pages read their headlines */
 news:{
  beer:[['The Full Pint','thefullpint.com'],['PorchDrinking','www.porchdrinking.com'],['Brewers Association','www.brewersassociation.org'],['CraftBeer.com','www.craftbeer.com']],
  whiskey:[['The Whiskey Wash','thewhiskeywash.com'],['Fred Minnick','www.fredminnick.com']]}}})();
