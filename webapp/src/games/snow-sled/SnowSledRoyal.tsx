import React,{useMemo,useState} from 'react';
import SnowSledGame from './SnowSledGame';
import { createSnowSledDependencies } from './snowSledDependencies';
import { createSnowSledDriver } from './SnowSledDriver';
import { SnowSledTrail } from './SnowSledTrail';
import { SnowSledAudio } from './SnowSledAudio';
import {SNOW_SLED_COURSES,resolveSnowSledCourse,type SnowSledCourseId} from './snowSledCourses';
const createTrail=()=>new SnowSledTrail({maxSegments:650,maxParticles:256,seconds:18,pixelRatio:Math.min(1.5,window.devicePixelRatio||1)});
const createAudio=()=>new SnowSledAudio();
export default function SnowSledRoyal({onExit}:{onExit:()=>void}) {
 const [courseId,setCourseId]=useState<SnowSledCourseId>(SNOW_SLED_COURSES[0].id);
 const course=resolveSnowSledCourse(courseId);
 const dependencies=useMemo(()=>createSnowSledDependencies(createSnowSledDriver,course,{humps:true}),[course]);
 return <SnowSledGame recovery onExit={onExit} dependencies={dependencies} createTrail={createTrail} createAudio={createAudio}
  courses={SNOW_SLED_COURSES} courseId={courseId} onCourseChange={id=>setCourseId(resolveSnowSledCourse(id).id)}
  venueName={course.label+' · '+course.distance+' m winter sprint'}/>;
}
