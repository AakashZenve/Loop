package com.loopiaz.model;

import jakarta.persistence.*;

@Entity
@Table(name = "filmiaz_profiles")
public class FilmiazProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false)
    private String role; // e.g. "DIRECTOR", "CINEMATOGRAPHER", "EDITOR", "COMPOSER"

    @Column(length = 2000)
    private String bio;

    private String imageUrl;
    private String notableWorks; // e.g. "Roja, Bombay, Dil Se, Ponniyin Selvan"
    private String awards; // e.g. "6 National Film Awards, Padma Shri"
    private boolean isPublicProfile = true;
    private boolean notRegisteredMember = true;
    private int orderIndex;

    public FilmiazProfile() {}

    public FilmiazProfile(String name, String role, String bio, String imageUrl, String notableWorks, String awards, int orderIndex) {
        this.name = name;
        this.role = role;
        this.bio = bio;
        this.imageUrl = imageUrl;
        this.notableWorks = notableWorks;
        this.awards = awards;
        this.orderIndex = orderIndex;
        this.isPublicProfile = true;
        this.notRegisteredMember = true;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getBio() { return bio; }
    public void setBio(String bio) { this.bio = bio; }

    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }

    public String getNotableWorks() { return notableWorks; }
    public void setNotableWorks(String notableWorks) { this.notableWorks = notableWorks; }

    public String getAwards() { return awards; }
    public void setAwards(String awards) { this.awards = awards; }

    public boolean isPublicProfile() { return isPublicProfile; }
    public void setPublicProfile(boolean publicProfile) { isPublicProfile = publicProfile; }

    public boolean isNotRegisteredMember() { return notRegisteredMember; }
    public void setNotRegisteredMember(boolean notRegisteredMember) { this.notRegisteredMember = notRegisteredMember; }

    public int getOrderIndex() { return orderIndex; }
    public void setOrderIndex(int orderIndex) { this.orderIndex = orderIndex; }
}
