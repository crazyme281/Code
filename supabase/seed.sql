-- Run after making one user an instructor (see README).
with c as (insert into courses(title,level,description,published,author_id)
  select 'Network Security: Nmap',2,'Discover hosts, ports and services legally.',true,id from profiles where role='instructor' limit 1 returning id),
m as (insert into modules(course_id,title) select id,'Nmap fundamentals' from c returning id),
l as (insert into lessons(module_id,title,content) select id,'What is Nmap?',
  E'Objectives: explain what Nmap does and when you may use it.\n\nNmap is a network scanner. Scan only systems you own or are authorised to test.\n\nTry on your own machine:\n  nmap --version\n  nmap --help' from m returning id)
insert into questions(lesson_id,prompt,options,answer,explanation)
  select id,'Which systems may you scan?','["Any public server","Only systems you are authorised to test","Any device on shared Wi-Fi"]',1,'Scanning requires permission.' from l;
