-- Жаңа Supabase жобаларында SQL арқылы жасалған кестелерге service_role (сервердің secret кілті)
-- автоматты түрде рұқсат алмайды. Сайттың сервері кестелерді тек осы рөлмен оқып-жазады.
-- (New Supabase projects do not grant SQL-created tables to service_role automatically.)
-- anon және authenticated рөлдеріне бұрынғыдай ештеңе берілмейді.

grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.teachers, public.classes, public.students, public.login_failures
  to service_role;
grant usage, select on all sequences in schema public to service_role;
