// Same render-only handoff pattern as Pool Royale. A normal local practice-free
// AI match only; neither the simulation nor the persisted camera owns this view.
export function snookerLocalAiRailScope({mode,playType,career,tournament,tableId,stakeAmount,hasStakeParam}={}){
 return mode==='ai'&&playType==='regular'&&!career&&!tournament&&!tableId&&
   stakeAmount===0&&!hasStakeParam;
}
export function snookerLocalAiRailAllowed({scope,isAiTurn,aiEnabled,online,hudTurn,hudOver,
 framePlayer,localSeat,frameOver,cueVisible,replay,activeShot,pocket,remote,top,manualTop,autoStrokeRail,look,gallery,inHand}={}){
 return Boolean(scope&&isAiTurn&&aiEnabled&&!online&&hudTurn===1&&!hudOver&&
   (framePlayer==='A'||framePlayer==='B')&&(localSeat==='A'||localSeat==='B')&&
   framePlayer!==localSeat&&!frameOver&&cueVisible&&!replay&&!activeShot&&!pocket&&
   !remote&&!manualTop&&(!top||autoStrokeRail)&&!look&&!gallery&&!inHand);
}
export function snookerDisplayedCamera(wasRendered,spectator,active,fallback){
 return wasRendered?spectator:(active??fallback);
}
export function snookerRailFrameDue(paced,wasRendered,allowed){
 return Boolean(paced||(wasRendered&&!allowed));
}

// The original timed rail hold mutates topViewRef, not the player's React view choice.
export function snookerAutomaticStrokeRail({shooting,cueAnimating,visible,preShotTop,manualTop,variant}={}){
 return Boolean(shooting&&cueAnimating&&visible&&!preShotTop&&!manualTop&&variant==='rail');
}
