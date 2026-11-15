{ pkgs }: {
  deps = [
    pkgs.jdk25
    pkgs.maven
    pkgs.nodejs-20_x
    pkgs.postgresql_16
  ];
}
